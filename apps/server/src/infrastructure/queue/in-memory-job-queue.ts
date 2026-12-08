import { randomUUID } from "node:crypto";
import type { EnqueueJobRequest, JobEnvelope, JobQueuePort } from "./job-queue.port";

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Disposable queue for local tests; not a production worker backend. */
export class InMemoryJobQueue implements JobQueuePort {
  private readonly pending: JobEnvelope[] = [];
  readonly deadLetters: Array<{ job: JobEnvelope; reason: string }> = [];

  async enqueue<TPayload>(request: EnqueueJobRequest<TPayload>): Promise<JobEnvelope<TPayload>> {
    if (!TENANT_ID.test(request.tenantId)) {
      throw new Error("Job tenantId must be a UUID");
    }
    if (!request.kind.trim()) {
      throw new Error("Job kind is required");
    }
    const job: JobEnvelope<TPayload> = {
      id: randomUUID(),
      tenantId: request.tenantId,
      kind: request.kind,
      payload: request.payload,
      attempt: 0,
      enqueuedAt: new Date().toISOString(),
    };
    this.pending.push(job as JobEnvelope);
    return job;
  }

  async pollNext(): Promise<JobEnvelope | null> {
    return this.pending.shift() ?? null;
  }

  async recordDeadLetter(job: JobEnvelope, reason: string): Promise<void> {
    this.deadLetters.push({ job, reason });
  }

  async acknowledge(jobId: string): Promise<void> {
    const index = this.pending.findIndex((job) => job.id === jobId);
    if (index >= 0) this.pending.splice(index, 1);
  }
}