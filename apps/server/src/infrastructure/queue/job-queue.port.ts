/** Tenant-scoped async job envelope (ADR-008 foundation). */
export interface JobEnvelope<TPayload = Record<string, unknown>> {
  id: string;
  tenantId: string;
  kind: string;
  payload: TPayload;
  attempt: number;
  enqueuedAt: string;
}

export interface EnqueueJobRequest<TPayload = Record<string, unknown>> {
  tenantId: string;
  kind: string;
  payload: TPayload;
}

export interface JobQueuePort {
  enqueue<TPayload>(request: EnqueueJobRequest<TPayload>): Promise<JobEnvelope<TPayload>>;
  /** Processes at most one job; returns null when the queue is empty. */
  pollNext(): Promise<JobEnvelope | null>;
  /** Records a terminal failure after retries are exhausted (observability hook). */
  recordDeadLetter(job: JobEnvelope, reason: string): Promise<void>;
  /** Optional for durable queues — release job for retry with visibility delay. */
  acknowledge?(jobId: string): Promise<void>;
  releaseWithBackoff?(job: JobEnvelope, reason: string, delaySeconds: number): Promise<void>;
}