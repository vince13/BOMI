import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { DatabaseNotConfiguredError } from "../../api/api-exception";
import type { DatabaseConnection } from "./database-pool";
import type { SessionQueryClient } from "./authorised-session";

export const DEFAULT_MEDIA_MAINTENANCE_CONNECT_TIMEOUT_MS = 10_000;
export const DEFAULT_MEDIA_MAINTENANCE_QUERY_TIMEOUT_MS = 30_000;

function readTimeout(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function mediaMaintenanceDatabaseTimeouts(
  env: Record<string, string | undefined> = process.env,
): { connectTimeoutMs: number; queryTimeoutMs: number } {
  return {
    connectTimeoutMs: readTimeout(
      env,
      "MEDIA_MAINTENANCE_DB_CONNECT_TIMEOUT_MS",
      DEFAULT_MEDIA_MAINTENANCE_CONNECT_TIMEOUT_MS,
      1_000,
      120_000,
    ),
    queryTimeoutMs: readTimeout(
      env,
      "MEDIA_MAINTENANCE_DB_QUERY_TIMEOUT_MS",
      DEFAULT_MEDIA_MAINTENANCE_QUERY_TIMEOUT_MS,
      1_000,
      300_000,
    ),
  };
}

function resolveMaintenanceConnectionString(): string | null {
  const raw = process.env.DATABASE_URL_MAINTENANCE ?? "";
  const connectionString = raw.trim();
  return connectionString.length > 0 ? connectionString : null;
}

/**
 * Dedicated database pool for scheduled media-maintenance work.
 * Intentionally does not fall back to DATABASE_URL_APP or DATABASE_URL: normal application
 * credentials must never be used for media maintenance functions.
 */
@Injectable()
export class MediaMaintenanceDatabasePool implements OnModuleDestroy {
  private pool: Pool | null = null;

  isConfigured(): boolean {
    return resolveMaintenanceConnectionString() !== null;
  }

  async acquire(): Promise<DatabaseConnection> {
    const pool = this.getPool();
    let client: PoolClient;
    try {
      client = await pool.connect();
    } catch {
      throw new DatabaseNotConfiguredError();
    }
    const sessionClient: SessionQueryClient = {
      async query<Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params?: readonly unknown[],
      ) {
        const result = await client.query(sql, [...(params ?? [])]);
        return { rows: result.rows as Row[], rowCount: result.rowCount };
      },
    };
    return {
      client: sessionClient,
      release(destroy = false) {
        client.release(destroy);
      },
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      const pool = this.pool;
      this.pool = null;
      try {
        await pool.end();
      } catch {
        // The disposable test container may already be stopping.
      }
    }
  }

  private getPool(): Pool {
    if (this.pool) return this.pool;
    const connectionString = resolveMaintenanceConnectionString();
    if (!connectionString) {
      console.error(
        JSON.stringify({
          event: "media_maintenance_database_config_missing",
        }),
      );
      throw new DatabaseNotConfiguredError();
    }
    const timeouts = mediaMaintenanceDatabaseTimeouts(process.env);
    this.pool = new Pool({
      connectionString,
      max: 1,
      idleTimeoutMillis: 60_000,
      connectionTimeoutMillis: timeouts.connectTimeoutMs,
      query_timeout: timeouts.queryTimeoutMs,
      statement_timeout: timeouts.queryTimeoutMs,
    });
    this.pool.on("error", () => {
      // Released broken clients are destroyed; no secrets are logged.
    });
    return this.pool;
  }
}
