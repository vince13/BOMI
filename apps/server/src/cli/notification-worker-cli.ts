import { Client } from "pg";
import {
  notificationWorkerClientErrorCode,
  notificationWorkerQueryClient,
} from "../bootstrap/notification-worker.bootstrap";
import { structuredLog } from "../infrastructure/observability/structured-log";
import { createMockNotificationAdapters } from "../modules/commerce/application/notification-adapters";
import {
  NotificationWorker,
  assertNotificationWorkerConnectionRole,
  resolveNotificationWorkerConfig,
} from "../modules/commerce/application/notification-worker";

/**
 * Dedicated notification worker CLI.
 * Usage: node dist/cli/notification-worker-cli.js [--once]
 * Requires DATABASE_URL_NOTIFICATION_WORKER and NOTIFICATION_RECIPIENT_HASH_SECRET.
 * Missing configuration logs a safe skip and exits without claiming or sending.
 */
async function main(): Promise<void> {
  const once = process.argv.includes("--once");
  const resolved = resolveNotificationWorkerConfig(process.env);
  if (!resolved.ok) {
    structuredLog("info", "worker.notification_skipped", { reason: resolved.reason });
    return;
  }
  const config = resolved.config;
  const client = new Client({ connectionString: config.connectionString });
  try {
    await client.connect();
  } catch (error) {
    structuredLog("error", "worker.notification_init_failed", {
      code: notificationWorkerClientErrorCode(error),
    });
    process.exitCode = 1;
    return;
  }
  let shuttingDown = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const stop = () => {
    shuttingDown = true;
    if (timer) clearInterval(timer);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    const queryClient = notificationWorkerQueryClient(client);
    if (!(await assertNotificationWorkerConnectionRole(queryClient))) {
      structuredLog("error", "worker.notification_skipped", {
        reason: "worker_role_not_permitted",
      });
      process.exitCode = 1;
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
    if (once) {
      try {
        const summary = await worker.runOnce();
        structuredLog("info", "worker.notification_run_complete", { ...summary });
      } catch (error) {
        structuredLog("error", "worker.notification_run_failed", {
          code: error instanceof Error ? error.message : "unknown",
        });
        process.exitCode = 1;
      }
      return;
    }
    structuredLog("info", "worker.notification_started", {
      poll_ms: config.pollMs,
      lease_seconds: config.leaseSeconds,
      batch_size: config.batchSize,
    });
    let running = false;
    const tick = async () => {
      if (shuttingDown || running) return;
      running = true;
      try {
        const summary = await worker.runOnce();
        if (summary.claimed > 0) {
          structuredLog("info", "worker.notification_run_complete", { ...summary });
        }
      } catch (error) {
        structuredLog("error", "worker.notification_tick_failed", {
          code: notificationWorkerClientErrorCode(error),
        });
      } finally {
        running = false;
      }
    };
    await tick();
    timer = setInterval(() => void tick(), config.pollMs);
    await new Promise<void>((resolve) => {
      const finish = () => {
        if (timer) clearInterval(timer);
        resolve();
      };
      process.once("SIGTERM", finish);
      process.once("SIGINT", finish);
    });
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (require.main === module) {
  void main();
}
