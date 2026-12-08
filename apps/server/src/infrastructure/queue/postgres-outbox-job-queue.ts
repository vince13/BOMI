import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";

export type OutboxDbClient = {
  query: PoolClient["query"];
};
import type { EnqueueJobRequest, JobEnvelope, JobQueuePort } from "./job-queue.port";

/**
 * Durable queue using a Postgres outbox table (disposable/local).
 * Production target: pgmq adapter (ADR-008) — see BOMI-PGMQ-MIGRATION-PROPOSAL-001.sql.
 */
export class PostgresOutboxJobQueue implements JobQueuePort {
  constructor(private readonly client: OutboxDbClient) {}

  static readonly DDL = `
CREATE TABLE IF NOT EXISTS bomi_job_outbox (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  kind text NOT NULL,
  payload jsonb NOT NULL,
  attempt integer NOT NULL DEFAULT 0,
  visible_at timestamptz NOT NULL DEFAULT now(),
  enqueued_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  dead_letter boolean NOT NULL DEFAULT false,
  failure_reason text
);`;

  async enqueue<TPayload>(request: EnqueueJobRequest<TPayload>): Promise<JobEnvelope<TPayload>> {
    const job: JobEnvelope<TPayload> = {
      id: randomUUID(),
      tenantId: request.tenantId,
      kind: request.kind,
      payload: request.payload,
      attempt: 0,
      enqueuedAt: new Date().toISOString(),
    };
    await this.client.query(
      `INSERT INTO bomi_job_outbox (id, tenant_id, kind, payload, attempt, visible_at, enqueued_at)
       VALUES ($1::uuid, $2::uuid, $3, $4::jsonb, 0, now(), now())`,
      [job.id, job.tenantId, job.kind, JSON.stringify(job.payload)],
    );
    return job;
  }

  async pollNext(): Promise<JobEnvelope | null> {
    const result = await this.client.query(
      `UPDATE bomi_job_outbox
       SET locked_at = now(), attempt = attempt + 1
       WHERE id = (
         SELECT id FROM bomi_job_outbox
         WHERE dead_letter = false AND visible_at <= now() AND locked_at IS NULL
         ORDER BY enqueued_at
         FOR UPDATE SKIP LOCKED
         LIMIT 1
       )
       RETURNING id, tenant_id, kind, payload, attempt, enqueued_at`,
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      tenantId: String(row.tenant_id),
      kind: String(row.kind),
      payload: row.payload as Record<string, unknown>,
      attempt: Number(row.attempt),
      enqueuedAt: new Date(row.enqueued_at).toISOString(),
    };
  }

  async acknowledge(jobId: string): Promise<void> {
    await this.client.query(`DELETE FROM bomi_job_outbox WHERE id = $1::uuid`, [jobId]);
  }

  async releaseWithBackoff(job: JobEnvelope, reason: string, delaySeconds: number): Promise<void> {
    await this.client.query(
      `UPDATE bomi_job_outbox
       SET locked_at = NULL, visible_at = now() + ($2 || ' seconds')::interval, failure_reason = $3
       WHERE id = $1::uuid`,
      [job.id, String(delaySeconds), reason],
    );
  }

  async recordDeadLetter(job: JobEnvelope, reason: string): Promise<void> {
    await this.client.query(
      `UPDATE bomi_job_outbox
       SET dead_letter = true, locked_at = NULL, failure_reason = $2
       WHERE id = $1::uuid`,
      [job.id, reason],
    );
  }
}