import { ApiException } from "../../api/api-exception";
import type { SessionQueryClient } from "../database/authorised-session";
import type { JobEnvelope } from "../queue/job-queue.port";

export const WORKER_PAYLOAD_OPERATING_BUSINESS_ID = "operatingBusinessId";
export const WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID = "actorUserAccountId";
export const WORKER_PAYLOAD_SYSTEM_SCOPE = "systemScope";

export type WorkerJobPayload = {
  [WORKER_PAYLOAD_OPERATING_BUSINESS_ID]?: string;
  [WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID]?: string;
  [WORKER_PAYLOAD_SYSTEM_SCOPE]?: boolean;
};

function readUuid(payload: WorkerJobPayload, key: keyof WorkerJobPayload): string | null {
  const raw = payload[key];
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !/^[0-9a-f-]{36}$/i.test(raw)) {
    throw new ApiException(400, "worker_job_invalid", `Job payload field ${String(key)} is invalid.`);
  }
  return raw;
}

/**
 * Establishes tenant (and optional operating business) GUCs for a background job on a pooled connection.
 * Clears operating business after the handler completes.
 */
export async function runJobWithWorkerOperatingContext<T>(
  client: SessionQueryClient,
  job: JobEnvelope<WorkerJobPayload>,
  handler: () => Promise<T>,
): Promise<T> {
  const payload = (job.payload ?? {}) as WorkerJobPayload;
  if (payload[WORKER_PAYLOAD_SYSTEM_SCOPE] === true) {
    await client.query("SELECT set_config('bomi.operating_business_id', '', false)");
    try {
      return await handler();
    } finally {
      await client.query("SELECT set_config('bomi.operating_business_id', '', false)");
    }
  }
  const operatingBusinessId = readUuid(payload, WORKER_PAYLOAD_OPERATING_BUSINESS_ID);
  if (!operatingBusinessId) {
    throw new ApiException(
      403,
      "worker_job_missing_context",
      "Business-scoped job requires operatingBusinessId in payload.",
    );
  }
  const actorId = readUuid(payload, WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID);
  if (!actorId) {
    throw new ApiException(
      403,
      "worker_job_missing_context",
      "Business-scoped job requires actorUserAccountId in payload.",
    );
  }
  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [job.tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [actorId]);
  await client.query("SELECT set_config('bomi.operating_business_id', '', false)");
  const allowed = await client.query<{ ok: boolean }>(
    `SELECT bomi.actor_may_operate_business($1::uuid) AS ok`,
    [operatingBusinessId],
  );
  if (!allowed.rows[0]?.ok) {
    throw new ApiException(
      403,
      "worker_job_unauthorised_business",
      "Job operating business is not authorised for the worker actor context.",
    );
  }
  await client.query("SELECT set_config('bomi.operating_business_id', $1, true)", [
    operatingBusinessId,
  ]);
  try {
    return await handler();
  } finally {
    await client.query("SELECT set_config('bomi.operating_business_id', '', false)");
    await client.query("SELECT set_config('bomi.user_account_id', '', false)");
    await client.query("SELECT set_config('bomi.tenant_id', '', false)");
  }
}