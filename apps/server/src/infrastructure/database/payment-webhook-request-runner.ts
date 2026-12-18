import { Injectable } from "@nestjs/common";
import { ApiException, DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "./authorised-session";
import { PaymentWebhookDatabasePool } from "./payment-webhook-database-pool";

/**
 * Transactional DB access for payment webhooks only.
 * Assumes SET LOCAL ROLE bomi_payment_webhook (EXECUTE on ingest function, no direct table DML).
 */
@Injectable()
export class PaymentWebhookRequestRunner {
  constructor(private readonly database: PaymentWebhookDatabasePool) {}

  async withWebhookRole<T>(work: (client: SessionQueryClient) => Promise<T>): Promise<T> {
    let connection: Awaited<ReturnType<PaymentWebhookDatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      await connection.client.query("BEGIN");
      await connection.client.query("SET LOCAL ROLE bomi_payment_webhook");
      const result = await work(connection.client);
      await connection.client.query("COMMIT");
      return result;
    } catch (error) {
      destroy = true;
      try {
        await connection?.client.query("ROLLBACK");
      } catch {
        /* transaction may already be aborted */
      }
      if (error instanceof ApiException) throw error;
      if (error instanceof DatabaseNotConfiguredError) {
        throw new ApiException(503, "database_not_configured", "Database is not configured.");
      }
      throw error;
    } finally {
      connection?.release(destroy);
    }
  }
}