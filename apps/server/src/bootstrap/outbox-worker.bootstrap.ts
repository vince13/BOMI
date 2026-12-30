import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import { PostgresOutboxJobQueue } from "../infrastructure/queue/postgres-outbox-job-queue";
import { OutboxJobWorker } from "../infrastructure/workers/outbox-job-worker";
import { runJobWithWorkerOperatingContext } from "../infrastructure/workers/worker-operating-context";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import { structuredLog } from "../infrastructure/observability/structured-log";

const POLL_MS = Number(process.env.BOMI_WORKER_POLL_MS ?? 5_000);

/**
 * Optional in-process outbox worker for staging/single-instance hosts.
 * Set BOMI_WORKER_MODE=outbox and apply bomi_job_outbox on the database first.
 */
export function startOutboxWorkerIfConfigured(app: INestApplication): void {
  if (process.env.BOMI_WORKER_MODE?.trim() !== "outbox") {
    return;
  }
  const connectionString =
    process.env.DATABASE_URL_APP?.trim() || process.env.DATABASE_URL?.trim() || "";
  if (!connectionString) {
    structuredLog("error", "worker.outbox_skip", { reason: "missing_database_url" });
    return;
  }

  const client = new Client({ connectionString });
  let timer: ReturnType<typeof setInterval> | null = null;
  let shuttingDown = false;

  void (async () => {
    try {
      await client.connect();
      await client.query(PostgresOutboxJobQueue.DDL);
    } catch (error) {
      structuredLog("error", "worker.outbox_init_failed", {
        reason: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    const queue = new PostgresOutboxJobQueue(client);
    const dbClient = client as unknown as SessionQueryClient;
    const worker = new OutboxJobWorker(
      queue,
      {
        "evidence.confirm": async () => undefined,
        "health.ping": async () => undefined,
      },
      async (job, run) => {
        const payload = job.payload ?? {};
        const legacySystem =
          (job.kind === "health.ping" || job.kind === "evidence.confirm") &&
          payload.operatingBusinessId == null &&
          payload.systemScope !== true;
        if (legacySystem) {
          await run();
          return;
        }
        await runJobWithWorkerOperatingContext(dbClient, job, run);
      },
    );
    structuredLog("info", "worker.outbox_started", { poll_ms: POLL_MS });
    timer = setInterval(() => {
      if (shuttingDown) return;
      void worker.processOne().catch((error) => {
        structuredLog("error", "worker.outbox_tick_failed", {
          reason: error instanceof Error ? error.message : String(error),
        });
      });
    }, POLL_MS);
  })();

  app.enableShutdownHooks();
  process.on("SIGTERM", () => {
    shuttingDown = true;
    if (timer) clearInterval(timer);
    void client.end().catch(() => undefined);
  });
}