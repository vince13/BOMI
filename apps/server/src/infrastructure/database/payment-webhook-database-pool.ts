import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";
import { DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "./authorised-session";

function resolvePaymentWebhookConnectionString(): string | null {
  const raw = process.env.DATABASE_URL_PAYMENT_WEBHOOK?.trim() ?? "";
  return raw.length > 0 ? raw : null;
}

function logPoolConnectFailure(error: unknown): void {
  const record =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : {};
  const code = typeof record.code === "string" ? record.code : null;
  const message = typeof record.message === "string" ? record.message : String(error);
  console.error(
    JSON.stringify({
      event: "payment_webhook_database_pool_connect_failed",
      code,
      message,
    }),
  );
}

export interface PaymentWebhookDatabaseConnection {
  client: SessionQueryClient;
  release(destroy?: boolean): void;
}

/**
 * Dedicated pool for payment webhook HTTP ingress only.
 * Never falls back to DATABASE_URL_APP or DATABASE_URL.
 */
@Injectable()
export class PaymentWebhookDatabasePool implements OnModuleDestroy {
  private pool: Pool | null = null;

  async acquire(): Promise<PaymentWebhookDatabaseConnection> {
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
        return { rows: result.rows as Row[] };
      },
    };
    return {
      client: sessionClient,
      release(destroy = false) {
        if (destroy) {
          client.release(true);
        } else {
          client.release();
        }
      },
    };
  }

  private getPool(): Pool {
    if (!this.pool) {
      const connectionString = resolvePaymentWebhookConnectionString();
      if (!connectionString) {
        throw new DatabaseNotConfiguredError();
      }
      this.pool = new Pool({ connectionString, max: 8 });
    }
    return this.pool;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
    this.pool = null;
  }
}