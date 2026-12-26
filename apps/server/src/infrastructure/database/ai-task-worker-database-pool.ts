import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { DatabaseNotConfiguredError } from "../../api/api-exception";
import type { DatabaseConnection } from "./database-pool";
import type { SessionQueryClient } from "./authorised-session";

export const DEFAULT_AI_TASK_WORKER_CONNECT_TIMEOUT_MS = 10_000;
export const DEFAULT_AI_TASK_WORKER_QUERY_TIMEOUT_MS = 30_000;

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

export function aiTaskWorkerDatabaseTimeouts(
  env: Record<string, string | undefined> = process.env,
): { connectTimeoutMs: number; queryTimeoutMs: number } {
  return {
    connectTimeoutMs: readTimeout(
      env,
      "AI_TASK_WORKER_DB_CONNECT_TIMEOUT_MS",
      DEFAULT_AI_TASK_WORKER_CONNECT_TIMEOUT_MS,
      1_000,
      120_000,
    ),
    queryTimeoutMs: readTimeout(
      env,
      "AI_TASK_WORKER_DB_QUERY_TIMEOUT_MS",
      DEFAULT_AI_TASK_WORKER_QUERY_TIMEOUT_MS,
      1_000,
      300_000,
    ),
  };
}

/**
 * The worker connection must use a login role that is only a member of the
 * function-only bomi_ai_task_worker role. It must never be an app, owner,
 * superuser, createdb/createrole or BYPASSRLS role.
 */
export function resolveAiTaskWorkerConnectionString(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = env.DATABASE_URL_AI_TASK_WORKER ?? "";
  const connectionString = raw.trim();
  return connectionString.length > 0 ? connectionString : null;
}

export class AiTaskWorkerSessionRoleError extends Error {
  constructor() {
    super("AI task worker database role is not permitted.");
    this.name = "AiTaskWorkerSessionRoleError";
  }
}

interface WorkerRoleRow extends Record<string, unknown> {
  role_name: string;
  rolsuper: boolean;
  rolbypassrls: boolean;
  rolcreatedb: boolean;
  rolcreaterole: boolean;
  worker_member: boolean;
  app_member: boolean;
  owner_member: boolean;
}

export async function assertAiTaskWorkerSessionRole(client: SessionQueryClient): Promise<void> {
  const result = await client.query<WorkerRoleRow>(
    `SELECT session_user AS role_name,
            r.rolsuper, r.rolbypassrls, r.rolcreatedb, r.rolcreaterole,
            pg_catalog.pg_has_role(session_user, 'bomi_ai_task_worker', 'MEMBER') AS worker_member,
            pg_catalog.pg_has_role(session_user, 'bomi_app', 'MEMBER') AS app_member,
            pg_catalog.pg_has_role(session_user, 'bomi_ai_task_worker_owner', 'MEMBER') AS owner_member
     FROM pg_catalog.pg_roles AS r
     WHERE r.rolname = session_user`,
  );
  const row = result.rows[0];
  if (
    !row ||
    row.role_name === "bomi_app" ||
    row.role_name === "bomi_ai_task_worker" ||
    row.role_name === "bomi_ai_task_worker_owner" ||
    row.rolsuper !== false ||
    row.rolbypassrls !== false ||
    row.rolcreatedb !== false ||
    row.rolcreaterole !== false ||
    row.worker_member !== true ||
    row.app_member !== false ||
    row.owner_member !== false
  ) {
    throw new AiTaskWorkerSessionRoleError();
  }
}

/**
 * Dedicated database pool for the disabled-by-default AI task worker.
 * Intentionally reads only DATABASE_URL_AI_TASK_WORKER and never falls back to
 * DATABASE_URL_APP or DATABASE_URL: application credentials must never be used
 * for worker RPCs.
 */
@Injectable()
export class AiTaskWorkerDatabasePool implements OnModuleDestroy {
  private pool: Pool | null = null;

  isConfigured(): boolean {
    return resolveAiTaskWorkerConnectionString() !== null;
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
    try {
      await assertAiTaskWorkerSessionRole(sessionClient);
    } catch (error) {
      client.release(true);
      if (error instanceof AiTaskWorkerSessionRoleError) throw error;
      throw new DatabaseNotConfiguredError();
    }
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
    const connectionString = resolveAiTaskWorkerConnectionString();
    if (!connectionString) {
      console.error(
        JSON.stringify({
          event: "ai_task_worker_database_config_missing",
        }),
      );
      throw new DatabaseNotConfiguredError();
    }
    const timeouts = aiTaskWorkerDatabaseTimeouts(process.env);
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
