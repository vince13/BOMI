import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "./authorised-session";

function resolveDatabaseConnectionString(): string | null {
  const raw = process.env.DATABASE_URL_APP ?? process.env.DATABASE_URL;
  const connectionString = raw?.trim() ?? "";
  return connectionString.length > 0 ? connectionString : null;
}

/** Logs pg connection failures without connection strings, passwords, or JWT material. */
function logPoolConnectFailure(error: unknown): void {
  const record =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : {};
  const code = typeof record.code === "string" ? record.code : null;
  const message = typeof record.message === "string" ? record.message : String(error);
  console.error(
    JSON.stringify({
      event: "database_pool_connect_failed",
      code,
      message,
    }),
  );
}

export interface DatabaseConnection {
  client: SessionQueryClient;
  /** Release a healthy connection, or destroy it after any transaction/cleanup failure. */
  release(destroy?: boolean): void;
}

@Injectable()
export class DatabasePool implements OnModuleDestroy {
  private pool: Pool | null = null;

  async acquire(): Promise<DatabaseConnection> {
    const pool = this.getPool();
    let client: PoolClient;
    try {
      client = await pool.connect();
    } catch (error) {
      logPoolConnectFailure(error);
      throw new DatabaseNotConfiguredError();
    }
    const sessionClient: SessionQueryClient = {
      async query<Row extends Record<string, unknown>>(sql: string, params?: readonly unknown[]) {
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
    if (this.pool) {
      return this.pool;
    }
    const connectionString = resolveDatabaseConnectionString();
    if (!connectionString) {
      console.error(
        JSON.stringify({
          event: "database_pool_config_missing",
          has_database_url_app: Boolean(process.env.DATABASE_URL_APP?.trim()),
          has_database_url: Boolean(process.env.DATABASE_URL?.trim()),
        }),
      );
      throw new DatabaseNotConfiguredError();
    }
    // Local-only escape hatch when the OS trust store cannot verify Supabase pooler TLS
    // (e.g. gate-b verification from a laptop). Never set on Render/Vercel production.
    const ssl =
      process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1"
        ? { rejectUnauthorized: false }
        : undefined;
    this.pool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      ssl,
    });
    this.pool.on("error", () => {
      // Released broken clients are destroyed; no secrets are logged.
    });
    return this.pool;
  }
}
