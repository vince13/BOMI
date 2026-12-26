import type {
  AiTaskOutput,
  AiTaskReviewDecision,
  AiTaskRunCreateInput,
  AiTaskRunListQuery,
  AiTaskRunReviewInput,
  AiTaskRunStatus,
} from "@bomi/validation";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { permissionGranted } from "../../organisation/application/require-permission";
import { findAiTaskDefinition } from "./task-catalogue";

const TASK_RUN_VISIBLE_PERMISSIONS = ["ai.run_task", "ai.review_output", "ai.read"] as const;

async function requireAiPermissionAnywhere(
  client: SessionQueryClient,
  codes: readonly string[],
): Promise<void> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM ai_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND access_grant.status = 'active'
         AND permission.code = ANY($1::text[])
     ) AS allowed`,
    [codes],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

async function requireAiPermissionAt(
  client: SessionQueryClient,
  codes: readonly string[],
  scopeType: string,
  scopeId: string,
): Promise<void> {
  for (const permissionCode of codes) {
    if (
      await permissionGranted(client, {
        table: "ai_permission_grants",
        permissionCode,
        scopeType: scopeType as never,
        scopeId,
      })
    ) {
      return;
    }
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

/**
 * Explicit application-level check in addition to RLS. Cross-tenant or unknown
 * runs always report 404 without revealing whether the id exists elsewhere.
 */
async function requireTaskRunAccess(
  client: SessionQueryClient,
  runId: string,
  codes: readonly string[],
): Promise<{ scopeType: string; scopeId: string; status: string }> {
  const result = await client.query<{
    scope_type: string;
    scope_id: string;
    status: string;
  }>(
    `SELECT scope_type, scope_id, status
     FROM ai_task_runs
     WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [runId],
  );
  const run = result.rows[0];
  if (!run) {
    throw new ApiException(404, "ai_task_not_found", "The AI task run was not found.");
  }
  await requireAiPermissionAt(client, codes, run.scope_type, run.scope_id);
  return { scopeType: run.scope_type, scopeId: run.scope_id, status: run.status };
}

function mapTaskRunError(error: unknown): never {
  if (error instanceof ApiException) throw error;
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === "42501") {
      throw new ApiException(403, "permission_denied", "AI task access is not granted.");
    }
    if (code === "23505") {
      throw new ApiException(
        409,
        "ai_idempotency_conflict",
        "That idempotency key was already used for a different task request.",
      );
    }
    if (code === "23514" || code === "22P02" || code === "22023") {
      throw new ApiException(400, "ai_task_request_invalid", "The AI task request is not valid.");
    }
    if (code === "P0002") {
      throw new ApiException(404, "ai_task_not_found", "The AI task run was not found.");
    }
  }
  throw error;
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function isoOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : iso(value);
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function textOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export async function createTaskRun(
  client: SessionQueryClient,
  input: AiTaskRunCreateInput,
): Promise<{ ok: true; id: string; created: boolean; status: AiTaskRunStatus }> {
  const definition = findAiTaskDefinition(input.taskKey);
  if (!definition) {
    throw new ApiException(400, "ai_task_unknown", "That AI analysis task is not available.");
  }
  if (!definition.supportedScopeTypes.includes(input.scopeType as never)) {
    throw new ApiException(
      400,
      "ai_task_scope_unsupported",
      "That AI analysis task is not available at this organisational level.",
    );
  }
  try {
    const result = await client.query<{
      run_id: string;
      was_created: boolean;
      run_status: string;
    }>(
      `SELECT run_id, was_created, run_status
       FROM bomi.create_ai_task_run($1, $2::int, $3::uuid, $4, $5::jsonb, $6, $7::uuid)`,
      [
        input.taskKey,
        definition.version,
        input.modelId,
        input.idempotencyKey,
        JSON.stringify(input.parameters),
        input.scopeType,
        input.scopeId,
      ],
    );
    const row = result.rows[0];
    if (!row?.run_id) {
      throw new ApiException(403, "permission_denied", "AI task access is not granted.");
    }
    return {
      ok: true,
      id: String(row.run_id),
      created: row.was_created === true,
      status: String(row.run_status) as AiTaskRunStatus,
    };
  } catch (error) {
    mapTaskRunError(error);
  }
}

interface TaskRunRow extends Record<string, unknown> {
  id: string;
  task_key: string;
  task_version: number;
  model_id: string;
  connection_id: string;
  status: string;
  scope_type: string;
  scope_id: string;
  requested_by_user_account_id: string;
  parameters: unknown;
  attempt: number;
  max_attempts: number;
  started_at: unknown;
  completed_at: unknown;
  error_code: string | null;
  error_retryable: boolean | null;
  provider_request_id: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cached_input_tokens: number | null;
  total_tokens: number | null;
  estimated_cost_usd: string | number | null;
  provider_reported_cost_usd: string | number | null;
  output: unknown;
  cancel_requested_at: unknown;
  created_at: unknown;
  updated_at: unknown;
  model_display_name: string | null;
  model_key: string | null;
  provider_key: string | null;
  connection_name: string | null;
  review_id: string | null;
  review_decision: string | null;
  review_conclusion: string | null;
  review_created_at: unknown;
  reviewer_user_account_id: string | null;
  citation_count: number;
}

const TASK_RUN_SELECT = `
  SELECT runs.id, runs.task_key, runs.task_version, runs.model_id, runs.connection_id,
         runs.status, runs.scope_type, runs.scope_id, runs.requested_by_user_account_id,
         runs.parameters, runs.attempt, runs.max_attempts, runs.started_at, runs.completed_at,
         runs.error_code, runs.error_retryable, runs.provider_request_id,
         runs.input_tokens, runs.output_tokens, runs.cached_input_tokens, runs.total_tokens,
         runs.estimated_cost_usd, runs.provider_reported_cost_usd, runs.output,
         runs.cancel_requested_at, runs.created_at, runs.updated_at,
         model.display_name AS model_display_name, model.model_key,
         connection.provider_key, connection.name AS connection_name,
         review.id AS review_id, review.decision AS review_decision,
         review.conclusion AS review_conclusion, review.created_at AS review_created_at,
         review.owner_user_account_id AS reviewer_user_account_id,
         (SELECT count(*)::int FROM ai_task_run_citations AS cite
           WHERE cite.tenant_id = runs.tenant_id AND cite.run_id = runs.id) AS citation_count
  FROM ai_task_runs AS runs
  LEFT JOIN ai_executable_models AS model
    ON model.tenant_id = runs.tenant_id AND model.id = runs.model_id
  LEFT JOIN ai_provider_connections AS connection
    ON connection.tenant_id = runs.tenant_id AND connection.id = runs.connection_id
  LEFT JOIN ai_task_run_reviews AS review
    ON review.tenant_id = runs.tenant_id AND review.run_id = runs.id
`;

function mapTaskRunRow(row: TaskRunRow) {
  const output =
    typeof row.output === "object" && row.output !== null ? (row.output as AiTaskOutput) : null;
  return {
    id: String(row.id),
    taskKey: String(row.task_key),
    taskVersion: Number(row.task_version),
    modelId: String(row.model_id),
    modelDisplayName: row.model_display_name ? String(row.model_display_name) : null,
    modelKey: row.model_key ? String(row.model_key) : null,
    providerKey: row.provider_key ? String(row.provider_key) : null,
    connectionName: row.connection_name ? String(row.connection_name) : null,
    connectionId: String(row.connection_id),
    status: String(row.status) as AiTaskRunStatus,
    provenance: row.review_id ? ("human_reviewed_ai" as const) : ("ai_generated" as const),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    requestedByUserAccountId: String(row.requested_by_user_account_id),
    parameters:
      typeof row.parameters === "object" && row.parameters !== null
        ? (row.parameters as Record<string, unknown>)
        : {},
    attempt: Number(row.attempt),
    maxAttempts: Number(row.max_attempts),
    startedAt: isoOrNull(row.started_at),
    completedAt: isoOrNull(row.completed_at),
    errorCode: textOrNull(row.error_code),
    errorRetryable:
      row.error_retryable === null || row.error_retryable === undefined
        ? null
        : row.error_retryable === true,
    providerRequestId: textOrNull(row.provider_request_id),
    inputTokens: numberOrNull(row.input_tokens),
    outputTokens: numberOrNull(row.output_tokens),
    cachedInputTokens: numberOrNull(row.cached_input_tokens),
    totalTokens: numberOrNull(row.total_tokens),
    estimatedCostUsd: numberOrNull(row.estimated_cost_usd),
    providerReportedCostUsd: numberOrNull(row.provider_reported_cost_usd),
    output,
    cancelRequestedAt: isoOrNull(row.cancel_requested_at),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    citationCount: Number(row.citation_count ?? 0),
    review: row.review_id
      ? {
          id: String(row.review_id),
          decision: String(row.review_decision) as AiTaskReviewDecision,
          conclusion: String(row.review_conclusion),
          reviewerUserAccountId: String(row.reviewer_user_account_id),
          createdAt: iso(row.review_created_at),
          provenance: "human_reviewed_ai" as const,
        }
      : null,
  };
}

export async function listTaskRuns(client: SessionQueryClient, query: AiTaskRunListQuery) {
  if (query.scopeType && query.scopeId) {
    await requireAiPermissionAt(
      client,
      TASK_RUN_VISIBLE_PERMISSIONS,
      query.scopeType,
      query.scopeId,
    );
  } else {
    await requireAiPermissionAnywhere(client, TASK_RUN_VISIBLE_PERMISSIONS);
  }
  const params: unknown[] = [];
  let where = "runs.tenant_id = bomi.current_tenant_id()";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    where += ` AND runs.scope_type = $${params.length - 1} AND runs.scope_id = $${params.length}::uuid`;
  }
  if (query.status) {
    params.push(query.status);
    where += ` AND runs.status = $${params.length}`;
  }
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query<TaskRunRow>(
    `${TASK_RUN_SELECT}
     WHERE ${where}
     ORDER BY runs.created_at DESC, runs.id
     LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows.map((row) => mapTaskRunRow(row));
}

export async function getTaskRunDetail(client: SessionQueryClient, runId: string) {
  await requireTaskRunAccess(client, runId, TASK_RUN_VISIBLE_PERMISSIONS);
  const result = await client.query<TaskRunRow>(
    `${TASK_RUN_SELECT}
     WHERE runs.tenant_id = bomi.current_tenant_id() AND runs.id = $1::uuid`,
    [runId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "ai_task_not_found", "The AI task run was not found.");
  }
  const [citations, attempts] = await Promise.all([
    client.query<Record<string, unknown>>(
      `SELECT citation_id, source_module, source_kind, source_table, source_id, created_at
       FROM ai_task_run_citations
       WHERE tenant_id = bomi.current_tenant_id() AND run_id = $1::uuid
       ORDER BY created_at, citation_id`,
      [runId],
    ),
    client.query<Record<string, unknown>>(
      `SELECT attempt_number, status, error_code, retryable, provider_request_id,
              input_tokens, output_tokens, cached_input_tokens, total_tokens,
              estimated_cost_usd, provider_reported_cost_usd, started_at, finished_at
       FROM ai_task_run_attempts
       WHERE tenant_id = bomi.current_tenant_id() AND run_id = $1::uuid
       ORDER BY attempt_number`,
      [runId],
    ),
  ]);
  return {
    ...mapTaskRunRow(row),
    citations: citations.rows.map((entry) => ({
      citationId: String(entry.citation_id),
      sourceModule: String(entry.source_module),
      sourceKind: String(entry.source_kind),
      sourceTable: String(entry.source_table),
      sourceId: String(entry.source_id),
      createdAt: iso(entry.created_at),
    })),
    attempts: attempts.rows.map((entry) => ({
      attemptNumber: Number(entry.attempt_number),
      status: String(entry.status),
      errorCode: textOrNull(entry.error_code),
      retryable:
        entry.retryable === null || entry.retryable === undefined ? null : entry.retryable === true,
      providerRequestId: textOrNull(entry.provider_request_id),
      inputTokens: numberOrNull(entry.input_tokens),
      outputTokens: numberOrNull(entry.output_tokens),
      cachedInputTokens: numberOrNull(entry.cached_input_tokens),
      totalTokens: numberOrNull(entry.total_tokens),
      estimatedCostUsd: numberOrNull(entry.estimated_cost_usd),
      providerReportedCostUsd: numberOrNull(entry.provider_reported_cost_usd),
      startedAt: iso(entry.started_at),
      finishedAt: isoOrNull(entry.finished_at),
    })),
  };
}

export async function reviewTaskRun(
  client: SessionQueryClient,
  runId: string,
  input: AiTaskRunReviewInput,
): Promise<{ ok: true; id: string }> {
  await requireTaskRunAccess(client, runId, ["ai.review_output"]);
  try {
    const result = await client.query<{ review_id: string }>(
      `SELECT bomi.review_ai_task_run($1::uuid, $2, $3) AS review_id`,
      [runId, input.decision, input.conclusion],
    );
    const id = result.rows[0]?.review_id;
    if (!id) throw new ApiException(403, "permission_denied", "AI review access is not granted.");
    return { ok: true, id: String(id) };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error) {
      const code = String((error as { code?: unknown }).code);
      if (code === "23505") {
        throw new ApiException(
          409,
          "ai_task_already_reviewed",
          "This AI output already has a human review.",
        );
      }
    }
    mapTaskRunError(error);
  }
}

export async function cancelTaskRun(
  client: SessionQueryClient,
  runId: string,
): Promise<{ ok: true; status: string }> {
  await requireTaskRunAccess(client, runId, ["ai.run_task"]);
  try {
    const result = await client.query<{ resulting_status: string }>(
      `SELECT bomi.cancel_ai_task_run($1::uuid) AS resulting_status`,
      [runId],
    );
    const status = result.rows[0]?.resulting_status;
    if (!status)
      throw new ApiException(403, "permission_denied", "AI task cancellation is not granted.");
    return { ok: true, status: String(status) };
  } catch (error) {
    mapTaskRunError(error);
  }
}

export async function getUsageSummary(
  client: SessionQueryClient,
  query: { scopeType?: string; scopeId?: string },
) {
  if (query.scopeType && query.scopeId) {
    await requireAiPermissionAt(
      client,
      TASK_RUN_VISIBLE_PERMISSIONS,
      query.scopeType,
      query.scopeId,
    );
  } else {
    await requireAiPermissionAnywhere(client, TASK_RUN_VISIBLE_PERMISSIONS);
  }
  const params: unknown[] = [];
  let scopeSql = "";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    scopeSql = ` AND runs.scope_type = $1 AND runs.scope_id = $2::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT attempts.tenant_id, runs.task_key, runs.scope_type, runs.scope_id,
            runs.model_id, model.display_name AS model_display_name, model.model_key,
            count(*)::int AS provider_attempts,
            COALESCE(SUM(attempts.input_tokens), 0)::bigint AS input_tokens,
            COALESCE(SUM(attempts.output_tokens), 0)::bigint AS output_tokens,
            COALESCE(SUM(attempts.cached_input_tokens), 0)::bigint AS cached_input_tokens,
            COALESCE(SUM(attempts.total_tokens), 0)::bigint AS total_tokens,
            COALESCE(SUM(attempts.estimated_cost_usd), 0)::numeric(18, 8) AS estimated_cost_usd,
            COALESCE(SUM(attempts.provider_reported_cost_usd), 0)::numeric(18, 8) AS provider_reported_cost_usd
     FROM ai_task_run_attempts AS attempts
     JOIN ai_task_runs AS runs
       ON runs.tenant_id = attempts.tenant_id AND runs.id = attempts.run_id
     LEFT JOIN ai_executable_models AS model
       ON model.tenant_id = runs.tenant_id AND model.id = runs.model_id
     WHERE attempts.tenant_id = bomi.current_tenant_id()${scopeSql}
     GROUP BY attempts.tenant_id, runs.task_key, runs.scope_type, runs.scope_id,
              runs.model_id, model.display_name, model.model_key
     ORDER BY estimated_cost_usd DESC, runs.task_key`,
    params,
  );
  return result.rows.map((row) => ({
    taskKey: String(row.task_key),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    modelId: String(row.model_id),
    modelDisplayName: row.model_display_name ? String(row.model_display_name) : null,
    modelKey: row.model_key ? String(row.model_key) : null,
    providerAttempts: Number(row.provider_attempts),
    inputTokens: Number(row.input_tokens),
    outputTokens: Number(row.output_tokens),
    cachedInputTokens: Number(row.cached_input_tokens),
    totalTokens: Number(row.total_tokens),
    estimatedCostUsd: Number(row.estimated_cost_usd),
    providerReportedCostUsd: Number(row.provider_reported_cost_usd),
  }));
}
