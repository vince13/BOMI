import type { JobEnvelope, JobQueuePort } from "../queue/job-queue.port";
import { structuredLog } from "../observability/structured-log";

export type JobHandler = (job: JobEnvelope) => Promise<void>;

export type JobContextRunner = (
  job: JobEnvelope,
  run: () => Promise<void>,
) => Promise<void>;

const MAX_ATTEMPTS = 5;

/**
 * Polls a JobQueuePort and runs handlers. Not a hosted worker service –
 * use from tests or when BOMI_WORKER_MODE=outbox locally.
 */
export class OutboxJobWorker {
  constructor(
    private readonly queue: JobQueuePort,
    private readonly handlers: Record<string, JobHandler>,
    private readonly contextRunner?: JobContextRunner,
  ) {}

  async processOne(): Promise<"idle" | "ok" | "retry" | "dead"> {
    const job = await this.queue.pollNext();
    if (!job) return "idle";
    const handler = this.handlers[job.kind];
    if (!handler) {
      await this.queue.recordDeadLetter(job, "unknown_job_kind");
      return "dead";
    }
    try {
      const runHandler = async () => {
        await handler(job);
      };
      if (this.contextRunner) {
        await this.contextRunner(job, runHandler);
      } else {
        await runHandler();
      }
      if (this.queue.acknowledge) {
        await this.queue.acknowledge(job.id);
      }
      structuredLog("info", "worker.job_ok", { job_id: job.id, kind: job.kind, tenant_id: job.tenantId });
      return "ok";
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (job.attempt >= MAX_ATTEMPTS) {
        await this.queue.recordDeadLetter(job, reason);
        structuredLog("error", "worker.job_dead", { job_id: job.id, kind: job.kind, reason });
        return "dead";
      }
      if (this.queue.releaseWithBackoff) {
        const delay = Math.min(60, 2 ** job.attempt);
        await this.queue.releaseWithBackoff(job, reason, delay);
      }
      structuredLog("warn", "worker.job_retry", { job_id: job.id, kind: job.kind, reason });
      return "retry";
    }
  }
}