import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import { structuredLog } from "../infrastructure/observability/structured-log";
import { createMockNotificationAdapters } from "../modules/commerce/application/notification-adapters";
import {
  NotificationWorker,
  assertNotificationWorkerConnectionRole,
  resolveNotificationWorkerConfig,
  type NotificationWorkerQueryClient,
} from "../modules/commerce/application/notification-worker";

export function notificationWorkerQueryClient(client: Client): NotificationWorkerQueryClient {
  return {
    async query<Row extends Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ) {
      const result = await client.query(sql, params ? [...params] : undefined);
      return { rows: result.rows as Row[], rowCount: result.rowCount };
    },
  };
}

export function notificationWorkerClientErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code?: unknown }).code ?? "unknown");
  }
  return "unknown";
}

/**
 * Optional in-process notification worker. Disabled by default; requires explicit
 * BOMI_NOTIFICATION_WORKER_MODE=in_process plus the dedicated worker database URL and
 * recipient hash secret. Never falls back to DATABASE_URL or DATABASE_URL_APP.
 */
export function startNotificationWorkerIfConfigured(app: INestApplication): void {
  const workerMode =
    process.env.BOMI_NOTIFICATION_WORKER_MODE?.trim() ||
    (process.env.BOMI_NOTIFICATION_WORKER === "1" ? "in_process" : "");
  if (workerMode !== "in_process") {
    return;
  }
  const resolved = resolveNotificationWorkerConfig(process.env);
  if (!resolved.ok) {
    structuredLog("info", "worker.notification_skipped", { reason: resolved.reason });
    return;
  }
  const config = resolved.config;
  const client = new Client({ connectionString: config.connectionString });
  let shuttingDown = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  void (async () => {
    try {
      await client.connect();
      const queryClient = notificationWorkerQueryClient(client);
      if (!(await assertNotificationWorkerConnectionRole(queryClient))) {
        structuredLog("error", "worker.notification_skipped", {
          reason: "worker_role_not_permitted",
        });
        await client.end().catch(() => undefined);
        return;
      }
      const worker = new NotificationWorker({
        client: queryClient,
        recipientHashSecret: config.recipientHashSecret,
        adapters: createMockNotificationAdapters({ capture: false }),
        leaseSeconds: config.leaseSeconds,
        batchSize: config.batchSize,
        optOutExpiryDays: config.optOutExpiryDays,
        publicWebOrigin: config.publicWebOrigin,
      });
      structuredLog("info", "worker.notification_started", {
        poll_ms: config.pollMs,
        lease_seconds: config.leaseSeconds,
        batch_size: config.batchSize,
      });
      timer = setInterval(() => {
        if (shuttingDown) return;
        void worker.runOnce().catch((error) => {
          structuredLog("error", "worker.notification_tick_failed", {
            code: notificationWorkerClientErrorCode(error),
          });
        });
      }, config.pollMs);
    } catch (error) {
      structuredLog("error", "worker.notification_init_failed", {
        code: notificationWorkerClientErrorCode(error),
      });
      await client.end().catch(() => undefined);
    }
  })();

  app.enableShutdownHooks();
  const stop = () => {
    shuttingDown = true;
    if (timer) clearInterval(timer);
    void client.end().catch(() => undefined);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
