import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "./authorised-session";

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
    } catch {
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
    const connectionString = process.env.DATABASE_URL_APP ?? process.env.DATABASE_URL;
    if (!connectionString) {
      throw new DatabaseNotConfiguredError();
    }
    this.pool = new Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
    this.pool.on("error", () => {
      // Released broken clients are destroyed; no secrets are logged.
    });
    return this.pool;
  }
}
