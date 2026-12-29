import type { SessionQueryClient } from "../../../../infrastructure/database/authorised-session";
import { POSTING_IDEMPOTENCY_KEY } from "./constants";

export async function beginPostingAttempt(
  client: SessionQueryClient,
  instanceId: string,
): Promise<"proceed" | "already_succeeded" | "in_progress"> {
  const existing = await client.query<{ status: string }>(
    `SELECT status FROM form_posting_attempts
      WHERE tenant_id = bomi.current_tenant_id()
        AND instance_id = $1::uuid
        AND idempotency_key = $2
      ORDER BY created_at DESC
      LIMIT 1`,
    [instanceId, POSTING_IDEMPOTENCY_KEY],
  );
  const prior = existing.rows[0]?.status;
  if (prior === "succeeded") return "already_succeeded";
  if (prior === "in_progress") return "in_progress";
  if (prior === "failed") {
    await client.query(
      `UPDATE form_posting_attempts
          SET status = 'in_progress', error_message = NULL, completed_at = NULL, created_at = now()
        WHERE tenant_id = bomi.current_tenant_id()
          AND instance_id = $1::uuid
          AND idempotency_key = $2
          AND status = 'failed'`,
      [instanceId, POSTING_IDEMPOTENCY_KEY],
    );
    return "proceed";
  }

  const inserted = await client.query<{ status: string }>(
    `INSERT INTO form_posting_attempts (tenant_id, instance_id, idempotency_key, status, created_by)
     VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'in_progress', bomi.current_user_account_id())
     ON CONFLICT (tenant_id, instance_id, idempotency_key) DO NOTHING
     RETURNING status`,
    [instanceId, POSTING_IDEMPOTENCY_KEY],
  );
  if (inserted.rows[0]?.status === "in_progress") return "proceed";
  const raced = await client.query<{ status: string }>(
    `SELECT status FROM form_posting_attempts
      WHERE tenant_id = bomi.current_tenant_id()
        AND instance_id = $1::uuid
        AND idempotency_key = $2`,
    [instanceId, POSTING_IDEMPOTENCY_KEY],
  );
  const status = raced.rows[0]?.status;
  if (status === "succeeded") return "already_succeeded";
  if (status === "in_progress") return "in_progress";
  return "in_progress";
}

export async function completePostingAttempt(
  client: SessionQueryClient,
  instanceId: string,
  outcome: { ok: true } | { ok: false; message: string },
): Promise<void> {
  await client.query(
    `UPDATE form_posting_attempts
        SET status = $3,
            error_message = $4,
            completed_at = now()
      WHERE tenant_id = bomi.current_tenant_id()
        AND instance_id = $1::uuid
        AND idempotency_key = $2
        AND status = 'in_progress'`,
    [
      instanceId,
      POSTING_IDEMPOTENCY_KEY,
      outcome.ok ? "succeeded" : "failed",
      outcome.ok ? null : outcome.message,
    ],
  );
}