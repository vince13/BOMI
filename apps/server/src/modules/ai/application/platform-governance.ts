import { randomUUID } from "node:crypto";
import type {
  AiAnalysisScheduleCreateInput,
  AiAnalysisScheduleRunInput,
  AiAnalysisScheduleStatusUpdateInput,
  AiDefaultModelInput,
  AiFindingWorkflowCreateInput,
  AiProviderConnectionTestInput,
  AiProviderKey,
  AiProviderListQuery,
  AiProviderNetworkSettings,
  AiUsageBudgetCreateInput,
  AiUsageBudgetUpdateInput,
} from "@bomi/validation";
import {
  aiAnalysisScheduleCreateSchema,
  aiAnalysisScheduleRunSchema,
  aiAnalysisScheduleStatusUpdateSchema,
  aiDefaultModelSchema,
  aiFindingWorkflowCreateSchema,
  aiProviderConnectionTestSchema,
  aiUsageBudgetCreateSchema,
  aiUsageBudgetUpdateSchema,
} from "@bomi/validation";
import { ApiException, DatabaseNotConfiguredError } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  AiTaskWorkerSessionRoleError,
  type AiTaskWorkerDatabasePool,
} from "../../../infrastructure/database/ai-task-worker-database-pool";
import {
  AiCredentialDecryptionError,
  AiCredentialKeyNotConfiguredError,
  AiCredentialKeyVersionError,
} from "../infrastructure/ai-credential-crypto";
import {
  AiProviderGateway,
  AiProviderGatewayError,
  type AiProviderConnectionRuntime,
} from "./provider-gateway";
import { decryptProviderApiKey } from "./provider-connections";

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

function sqlState(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

function mapGovernanceError(
  error: unknown,
  options: {
    permissionMessage?: string;
    conflictCode?: string;
    conflictMessage?: string;
    invalidCode?: string;
    invalidMessage?: string;
  } = {},
): never {
  if (error instanceof ApiException) throw error;
  if (
    error instanceof AiCredentialKeyNotConfiguredError ||
    error instanceof AiCredentialKeyVersionError ||
    error instanceof AiCredentialDecryptionError ||
    error instanceof DatabaseNotConfiguredError ||
    error instanceof AiTaskWorkerSessionRoleError
  ) {
    throw new ApiException(
      503,
      "ai_governance_unavailable",
      "The AI testing or credential service is not configured on the server.",
    );
  }
  const code = sqlState(error);
  if (code === "42501") {
    throw new ApiException(
      403,
      "permission_denied",
      options.permissionMessage ?? "You do not have permission for this AI action.",
    );
  }
  if (code === "P0B01") {
    throw new ApiException(
      409,
      "ai_usage_budget_reached",
      "This month's AI usage budget for this level has been reached. Ask an administrator to review the budget before starting new analyses.",
    );
  }
  if (code === "23505") {
    throw new ApiException(
      409,
      options.conflictCode ?? "ai_record_conflict",
      options.conflictMessage ?? "That AI record already exists or conflicts with an existing one.",
    );
  }
  if (code === "P0002") {
    throw new ApiException(404, "ai_record_not_found", "The AI record was not found.");
  }
  if (code === "23514" || code === "22P02" || code === "22023" || code === "22007") {
    throw new ApiException(
      400,
      options.invalidCode ?? "ai_configuration_invalid",
      options.invalidMessage ?? "The AI request is not valid. Check the values and try again.",
    );
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Provider connection checks
// ---------------------------------------------------------------------------

interface WorkerTestTarget {
  tenantId: string;
  connectionId: string;
  providerKey: AiProviderKey;
  ownership: "business_owned";
  endpointUrl: string;
  modelAllowlist: string[];
  networkSettings: AiProviderNetworkSettings;
  modelId: string;
  modelKey: string;
  maxOutputTokens: number;
  credential: {
    ciphertext: string;
    iv: string;
    tag: string;
    keyVersion: number;
    fingerprint: string;
  };
}

function parseWorkerTestTarget(raw: unknown): WorkerTestTarget {
  if (typeof raw !== "object" || raw === null) {
    throw new ApiException(
      503,
      "ai_provider_test_unavailable",
      "The provider test could not be prepared.",
    );
  }
  const record = raw as Record<string, unknown>;
  if (record.ownership !== "business_owned") {
    throw new ApiException(
      403,
      "permission_denied",
      "Only business-owned provider connections can be tested.",
    );
  }
  const credential =
    typeof record.credential === "object" && record.credential !== null
      ? (record.credential as Record<string, unknown>)
      : null;
  const maxOutputTokens = Number(record.max_output_tokens);
  const keyVersion = credential ? Number(credential.key_version) : NaN;
  if (
    !credential ||
    typeof record.tenant_id !== "string" ||
    typeof record.connection_id !== "string" ||
    typeof record.provider_key !== "string" ||
    typeof record.endpoint_url !== "string" ||
    typeof record.model_id !== "string" ||
    typeof record.model_key !== "string" ||
    !Number.isFinite(maxOutputTokens) ||
    !Number.isFinite(keyVersion) ||
    typeof credential.ciphertext !== "string" ||
    typeof credential.iv !== "string" ||
    typeof credential.tag !== "string" ||
    typeof credential.fingerprint !== "string"
  ) {
    throw new ApiException(
      503,
      "ai_provider_test_unavailable",
      "The provider test could not be prepared.",
    );
  }
  return {
    tenantId: record.tenant_id,
    connectionId: record.connection_id,
    providerKey: record.provider_key as AiProviderKey,
    ownership: "business_owned",
    endpointUrl: record.endpoint_url,
    modelAllowlist: Array.isArray(record.model_allowlist)
      ? record.model_allowlist.map((entry) => String(entry))
      : [],
    networkSettings:
      typeof record.network_settings === "object" && record.network_settings !== null
        ? (record.network_settings as AiProviderNetworkSettings)
        : {},
    modelId: record.model_id,
    modelKey: record.model_key,
    maxOutputTokens,
    credential: {
      ciphertext: credential.ciphertext,
      iv: credential.iv,
      tag: credential.tag,
      keyVersion,
      fingerprint: credential.fingerprint,
    },
  };
}

export interface ProviderConnectionTestOutcome {
  status: "succeeded" | "failed";
  latencyMs: number;
  errorCode: string | null;
}

const SAFE_PROVIDER_TEST_ERROR_CODES = new Set([
  "provider_credential_missing",
  "provider_model_not_allowed",
  "provider_adapter_unavailable",
  "provider_request_invalid",
  "provider_network_error",
  "provider_timeout",
  "provider_cancelled",
  "provider_response_too_large",
  "provider_rate_limited",
  "provider_unavailable",
  "provider_auth_failed",
  "provider_request_rejected",
  "provider_response_invalid",
  "provider_usage_invalid",
  "endpoint_invalid",
  "endpoint_host_not_allowed",
  "endpoint_host_not_allowlisted",
  "endpoint_private_address_blocked",
  "endpoint_private_network_not_allowed",
  "endpoint_resolution_failed",
  "endpoint_resolved_address_blocked",
  "credential_unavailable",
  "provider_test_failed",
]);

export function safeProviderTestErrorCode(error: unknown): string {
  if (error instanceof AiProviderGatewayError) {
    return SAFE_PROVIDER_TEST_ERROR_CODES.has(error.code) ? error.code : "provider_test_failed";
  }
  return "provider_test_failed";
}

/**
 * Reads the synthetic-test target and credential through the dedicated worker
 * database login. The app role never receives credential material. The worker
 * transaction ends before any outbound provider I/O.
 */
export async function runSyntheticProviderProbe(
  workerDatabase: AiTaskWorkerDatabasePool,
  gateway: AiProviderGateway,
  input: {
    tenantId: string;
    userAccountId: string;
    connectionId: string;
    modelId: string;
  },
): Promise<ProviderConnectionTestOutcome> {
  let connection;
  try {
    connection = await workerDatabase.acquire();
  } catch (error) {
    mapGovernanceError(error);
  }
  let target: WorkerTestTarget;
  let destroy = false;
  try {
    await connection.client.query("BEGIN");
    await connection.client.query("SET LOCAL ROLE bomi_ai_task_worker");
    await connection.client.query("SELECT set_config('bomi.tenant_id', $1, true)", [
      input.tenantId,
    ]);
    await connection.client.query("SELECT set_config('bomi.user_account_id', $1, true)", [
      input.userAccountId,
    ]);
    const result = await connection.client.query<{ target: unknown }>(
      `SELECT bomi.read_ai_connection_test_target($1::uuid, $2::uuid) AS target`,
      [input.connectionId, input.modelId],
    );
    await connection.client.query("COMMIT");
    target = parseWorkerTestTarget(result.rows[0]?.target);
    if (
      target.tenantId !== input.tenantId ||
      target.connectionId !== input.connectionId ||
      target.modelId !== input.modelId
    ) {
      throw new ApiException(
        503,
        "ai_provider_test_unavailable",
        "The provider test target did not match the request.",
      );
    }
  } catch (error) {
    destroy = true;
    try {
      await connection.client.query("ROLLBACK");
    } catch {
      // Connection will be destroyed.
    }
    if (error instanceof ApiException) throw error;
    const code = sqlState(error);
    if (code === "42501") {
      throw new ApiException(403, "permission_denied", "You cannot test this provider connection.");
    }
    if (code === "23514") {
      throw new ApiException(
        400,
        "ai_provider_test_invalid",
        "The selected model is not active on this provider connection.",
      );
    }
    mapGovernanceError(error);
  } finally {
    connection.release(destroy);
  }

  let apiKey: string;
  try {
    apiKey = decryptProviderApiKey(target.credential, {
      tenantId: input.tenantId,
      connectionId: target.connectionId,
    });
  } catch (error) {
    mapGovernanceError(error);
  }

  const runtime: AiProviderConnectionRuntime = {
    id: target.connectionId,
    providerKey: target.providerKey,
    endpointUrl: target.endpointUrl,
    modelAllowlist: target.modelAllowlist,
    network: target.networkSettings,
    ownership: target.ownership,
  };
  const startedAt = Date.now();
  try {
    await gateway.complete({
      connection: runtime,
      apiKey,
      request: {
        model: target.modelKey,
        systemPrompt:
          'You are a synthetic BOMI connectivity check. Return a JSON object with {"ok":true} and no other content.',
        userPrompt:
          'Synthetic connectivity check only. No business data is included. Reply with {"ok":true}.',
        maxOutputTokens: Math.max(16, Math.min(target.maxOutputTokens, 128)),
        temperature: 0,
        timeoutMs: 20_000,
        jsonObjectOutput: false,
        disableReasoning: target.providerKey === "openrouter",
      },
    });
    return {
      status: "succeeded",
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 120_000)),
      errorCode: null,
    };
  } catch (error) {
    return {
      status: "failed",
      latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 120_000)),
      errorCode: safeProviderTestErrorCode(error),
    };
  }
}

export async function recordProviderConnectionTest(
  client: SessionQueryClient,
  connectionId: string,
  input: AiProviderConnectionTestInput,
  outcome: ProviderConnectionTestOutcome,
): Promise<{
  ok: true;
  id: string;
  status: "succeeded" | "failed";
  latencyMs: number;
  errorCode: string | null;
}> {
  const parsed = aiProviderConnectionTestSchema.parse(input);
  try {
    const result = await client.query<{ id: string }>(
      `SELECT bomi.record_ai_provider_connection_test(
         $1::uuid, $2::uuid, $3, $4::int, $5
       ) AS id`,
      [connectionId, parsed.modelId, outcome.status, outcome.latencyMs, outcome.errorCode],
    );
    const id = result.rows[0]?.id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "You cannot test this provider connection.");
    }
    return {
      ok: true,
      id,
      status: outcome.status,
      latencyMs: outcome.latencyMs,
      errorCode: outcome.errorCode,
    };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot test this provider connection.",
      invalidMessage: "The provider connection or model is not active.",
    });
  }
}

export async function deleteProviderConnectionTest(
  client: SessionQueryClient,
  testId: string,
): Promise<{ ok: true; id: string }> {
  try {
    const result = await client.query<{ test_id: string }>(
      `SELECT bomi.delete_ai_provider_connection_test($1::uuid) AS test_id`,
      [testId],
    );
    const id = result.rows[0]?.test_id;
    if (typeof id !== "string") {
      throw new ApiException(403, "permission_denied", "You cannot remove this provider check.");
    }
    return { ok: true, id };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot remove this provider check.",
      invalidMessage: "This provider check record could not be removed.",
    });
  }
}

export async function listProviderConnectionTests(
  client: SessionQueryClient,
  query: AiProviderListQuery,
) {
  const params: unknown[] = [];
  let scopeSql = "";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    scopeSql = ` AND connection.scope_type = $1 AND connection.scope_id = $2::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT test.id, test.connection_id, test.model_id, test.status,
            test.latency_ms, test.error_code, test.tested_by_user_account_id,
            test.created_at, model.display_name AS model_display_name,
            model.model_key, connection.name AS connection_name,
            connection.provider_key, connection.scope_type, connection.scope_id
     FROM ai_provider_connection_tests AS test
     JOIN ai_provider_connections AS connection
       ON connection.tenant_id = test.tenant_id AND connection.id = test.connection_id
     LEFT JOIN ai_executable_models AS model
       ON model.tenant_id = test.tenant_id AND model.id = test.model_id
     WHERE test.tenant_id = bomi.current_tenant_id()${scopeSql}
     ORDER BY test.created_at DESC, test.id
     LIMIT 100`,
    params,
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    connectionId: String(row.connection_id),
    modelId: String(row.model_id),
    modelDisplayName: textOrNull(row.model_display_name),
    modelKey: textOrNull(row.model_key),
    connectionName: textOrNull(row.connection_name),
    providerKey: textOrNull(row.provider_key),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    status: String(row.status) as "succeeded" | "failed",
    latencyMs: Number(row.latency_ms),
    errorCode: textOrNull(row.error_code),
    testedByUserAccountId: String(row.tested_by_user_account_id),
    createdAt: iso(row.created_at),
  }));
}

// ---------------------------------------------------------------------------
// Default model
// ---------------------------------------------------------------------------

export async function setDefaultModel(
  client: SessionQueryClient,
  input: AiDefaultModelInput,
): Promise<{ ok: true }> {
  const parsed = aiDefaultModelSchema.parse(input);
  try {
    await client.query(`SELECT bomi.set_ai_default_model($1::uuid)`, [parsed.modelId]);
    return { ok: true };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot choose a default model at this level.",
      invalidMessage:
        "Only an active model on an active connection at this level can be the default.",
    });
  }
}

export async function listDefaultModels(client: SessionQueryClient, query: AiProviderListQuery) {
  const params: unknown[] = [];
  let scopeSql = "";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    scopeSql = ` AND defaults.scope_type = $1 AND defaults.scope_id = $2::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT defaults.scope_type, defaults.scope_id, defaults.model_id,
            defaults.updated_by_user_account_id, defaults.updated_at,
            model.display_name AS model_display_name, model.model_key,
            connection.name AS connection_name, connection.provider_key
     FROM ai_default_models AS defaults
     JOIN ai_executable_models AS model
       ON model.tenant_id = defaults.tenant_id AND model.id = defaults.model_id
     JOIN ai_provider_connections AS connection
       ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
     WHERE defaults.tenant_id = bomi.current_tenant_id()${scopeSql}
     ORDER BY defaults.scope_type, defaults.scope_id`,
    params,
  );
  return result.rows.map((row) => ({
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    modelId: String(row.model_id),
    modelDisplayName: textOrNull(row.model_display_name),
    modelKey: textOrNull(row.model_key),
    connectionName: textOrNull(row.connection_name),
    providerKey: textOrNull(row.provider_key),
    updatedByUserAccountId: String(row.updated_by_user_account_id),
    updatedAt: iso(row.updated_at),
  }));
}

// ---------------------------------------------------------------------------
// Usage summary and budgets
// ---------------------------------------------------------------------------

export async function readUsageSummary(
  client: SessionQueryClient,
  query: { scopeType?: string; scopeId?: string },
) {
  const params = query.scopeType && query.scopeId ? [query.scopeType, query.scopeId] : [null, null];
  const result = await client.query<Record<string, unknown>>(
    `SELECT * FROM bomi.read_ai_usage_summary($1, $2::uuid)`,
    params,
  );
  return result.rows.map((row) => ({
    taskKey: String(row.task_key),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    modelId: String(row.model_id),
    modelDisplayName: textOrNull(row.model_display_name),
    modelKey: textOrNull(row.model_key),
    providerKey: textOrNull(row.provider_key),
    connectionName: textOrNull(row.connection_name),
    providerAttempts: Number(row.provider_attempts ?? 0),
    inputTokens: Number(row.input_tokens ?? 0),
    outputTokens: Number(row.output_tokens ?? 0),
    cachedInputTokens: Number(row.cached_input_tokens ?? 0),
    totalTokens: Number(row.total_tokens ?? 0),
    estimatedCostUsd: Number(row.estimated_cost_usd ?? 0),
    providerReportedCostUsd: Number(row.provider_reported_cost_usd ?? 0),
  }));
}

function mapBudgetProgress(row: Record<string, unknown>) {
  const monthlyLimitUsd = Number(row.monthly_limit_usd ?? 0);
  const monthSpentUsd = Number(row.month_spent_usd ?? 0);
  const monthPercentUsed =
    monthlyLimitUsd > 0
      ? Math.round((monthSpentUsd / monthlyLimitUsd) * 10_000) / 100
      : monthSpentUsd > 0
        ? 100
        : 0;
  return {
    id: String(row.id),
    name: String(row.name),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    monthlyLimitUsd,
    warningThresholdPercent: Number(row.warning_threshold_percent),
    enforcementMode: String(row.enforcement_mode) as "monitor" | "block_new_runs",
    status: String(row.status) as "active" | "archived",
    ownerUserAccountId: String(row.owner_user_account_id),
    monthSpentUsd,
    monthRunCount: Number(row.month_run_count ?? 0),
    monthPercentUsed,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listUsageBudgets(client: SessionQueryClient, query: AiProviderListQuery) {
  const params = query.scopeType && query.scopeId ? [query.scopeType, query.scopeId] : [null, null];
  const result = await client.query<Record<string, unknown>>(
    `SELECT * FROM bomi.list_ai_usage_budget_progress($1, $2::uuid)`,
    params,
  );
  return result.rows.map(mapBudgetProgress);
}

export async function createUsageBudget(
  client: SessionQueryClient,
  input: AiUsageBudgetCreateInput,
): Promise<{ ok: true; id: string }> {
  const parsed = aiUsageBudgetCreateSchema.parse(input);
  const id = randomUUID();
  try {
    const result = await client.query<{ id: string }>(
      `SELECT bomi.create_ai_usage_budget(
         $1::uuid, $2, $3, $4::uuid, $5::numeric, $6::int, $7
       ) AS id`,
      [
        id,
        parsed.name,
        parsed.scopeType,
        parsed.scopeId,
        parsed.monthlyLimitUsd,
        parsed.warningThresholdPercent,
        parsed.enforcementMode,
      ],
    );
    const createdId = result.rows[0]?.id;
    if (typeof createdId !== "string") {
      throw new ApiException(
        403,
        "permission_denied",
        "You cannot manage AI budgets at this level.",
      );
    }
    return { ok: true, id: createdId };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot manage AI budgets at this level.",
      conflictCode: "ai_budget_exists",
      conflictMessage:
        "This level already has an active AI usage budget. Update or archive it instead.",
      invalidMessage: "Check the budget name, limit, warning threshold and mode.",
    });
  }
}

export async function updateUsageBudget(
  client: SessionQueryClient,
  budgetId: string,
  input: AiUsageBudgetUpdateInput,
): Promise<{ ok: true }> {
  const parsed = aiUsageBudgetUpdateSchema.parse(input);
  try {
    await client.query(
      `SELECT bomi.update_ai_usage_budget($1::uuid, $2, $3::numeric, $4::int, $5)`,
      [
        budgetId,
        parsed.status,
        parsed.monthlyLimitUsd,
        parsed.warningThresholdPercent,
        parsed.enforcementMode,
      ],
    );
    return { ok: true };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot manage AI budgets at this level.",
      conflictMessage: "This budget conflicts with another record.",
      invalidMessage: "Check the budget status, limit, warning threshold and mode.",
    });
  }
}

// ---------------------------------------------------------------------------
// Schedules
// ---------------------------------------------------------------------------

function mapScheduleRow(row: Record<string, unknown>) {
  let parameters: Record<string, unknown> = {};
  if (typeof row.parameters === "object" && row.parameters !== null) {
    parameters = row.parameters as Record<string, unknown>;
  }
  return {
    id: String(row.id),
    name: String(row.name),
    taskKey: String(row.task_key),
    taskVersion: Number(row.task_version),
    modelId: String(row.model_id),
    modelDisplayName: textOrNull(row.model_display_name),
    modelKey: textOrNull(row.model_key),
    connectionName: textOrNull(row.connection_name),
    providerKey: textOrNull(row.provider_key),
    scopeType: String(row.scope_type),
    scopeId: String(row.scope_id),
    parameters,
    cadence: String(row.cadence) as "daily" | "weekly" | "monthly",
    nextRunAt: iso(row.next_run_at),
    lastRunAt: isoOrNull(row.last_run_at),
    lastTaskRunId: textOrNull(row.last_task_run_id),
    runCount: Number(row.run_count ?? 0),
    status: String(row.status) as "active" | "paused",
    createdByUserAccountId: String(row.created_by_user_account_id),
    ownerUserAccountId: String(row.owner_user_account_id),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listAnalysisSchedules(
  client: SessionQueryClient,
  query: AiProviderListQuery,
) {
  const params: unknown[] = [];
  let scopeSql = "";
  if (query.scopeType && query.scopeId) {
    params.push(query.scopeType, query.scopeId);
    scopeSql = ` AND schedule.scope_type = $1 AND schedule.scope_id = $2::uuid`;
  }
  const result = await client.query<Record<string, unknown>>(
    `SELECT schedule.id, schedule.name, schedule.task_key, schedule.task_version,
            schedule.model_id, schedule.scope_type, schedule.scope_id,
            schedule.parameters, schedule.cadence, schedule.next_run_at,
            schedule.last_run_at, schedule.last_task_run_id, schedule.status,
            schedule.created_by_user_account_id, schedule.owner_user_account_id,
            schedule.created_at, schedule.updated_at,
            model.display_name AS model_display_name, model.model_key,
            connection.name AS connection_name, connection.provider_key,
            (SELECT count(*)::int FROM ai_analysis_schedule_runs AS sr
              WHERE sr.tenant_id = schedule.tenant_id AND sr.schedule_id = schedule.id) AS run_count
     FROM ai_analysis_schedules AS schedule
     JOIN ai_executable_models AS model
       ON model.tenant_id = schedule.tenant_id AND model.id = schedule.model_id
     JOIN ai_provider_connections AS connection
       ON connection.tenant_id = model.tenant_id AND connection.id = model.connection_id
     WHERE schedule.tenant_id = bomi.current_tenant_id()${scopeSql}
     ORDER BY schedule.next_run_at ASC, schedule.id
     LIMIT 200`,
    params,
  );
  return result.rows.map(mapScheduleRow);
}

export async function createAnalysisSchedule(
  client: SessionQueryClient,
  input: AiAnalysisScheduleCreateInput,
): Promise<{ ok: true; id: string }> {
  const parsed = aiAnalysisScheduleCreateSchema.parse(input);
  const id = randomUUID();
  try {
    const result = await client.query<{ id: string }>(
      `SELECT bomi.create_ai_analysis_schedule(
         $1::uuid, $2, $3, $4::uuid, $5, $6::uuid, $7::jsonb, $8, $9::timestamptz
       ) AS id`,
      [
        id,
        parsed.name,
        parsed.taskKey,
        parsed.modelId,
        parsed.scopeType,
        parsed.scopeId,
        JSON.stringify(parsed.parameters),
        parsed.cadence,
        parsed.firstRunAt ?? null,
      ],
    );
    const createdId = result.rows[0]?.id;
    if (typeof createdId !== "string") {
      throw new ApiException(
        403,
        "permission_denied",
        "You cannot manage analysis schedules here.",
      );
    }
    return { ok: true, id: createdId };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage:
        "You need schedule management, task execution and the module permission at this level.",
      conflictCode: "ai_schedule_conflict",
      conflictMessage: "That schedule conflicts with an existing schedule.",
      invalidMessage: "Check the schedule name, task, model, cadence and parameters.",
    });
  }
}

export async function updateAnalysisScheduleStatus(
  client: SessionQueryClient,
  scheduleId: string,
  input: AiAnalysisScheduleStatusUpdateInput,
): Promise<{ ok: true }> {
  const parsed = aiAnalysisScheduleStatusUpdateSchema.parse(input);
  try {
    await client.query(`SELECT bomi.update_ai_analysis_schedule_status($1::uuid, $2)`, [
      scheduleId,
      parsed.status,
    ]);
    return { ok: true };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot manage this analysis schedule.",
      invalidMessage: "The schedule status is not valid.",
    });
  }
}

export async function runAnalysisSchedule(
  client: SessionQueryClient,
  scheduleId: string,
  input: AiAnalysisScheduleRunInput,
): Promise<{ ok: true; taskRunId: string }> {
  const parsed = aiAnalysisScheduleRunSchema.parse(input);
  try {
    const result = await client.query<{ run_id: string }>(
      `SELECT bomi.run_ai_analysis_schedule($1::uuid, $2::timestamptz) AS run_id`,
      [scheduleId, parsed.scheduledFor ?? null],
    );
    const taskRunId = result.rows[0]?.run_id;
    if (typeof taskRunId !== "string") {
      throw new ApiException(403, "permission_denied", "You cannot run this analysis schedule.");
    }
    return { ok: true, taskRunId };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage: "You cannot run this analysis schedule.",
      conflictCode: "ai_schedule_slot_already_queued",
      conflictMessage: "This schedule slot has already been queued.",
      invalidMessage: "The schedule is paused or its model, task or permissions are not available.",
    });
  }
}

// ---------------------------------------------------------------------------
// Reviewed finding -> ordinary workflow task
// ---------------------------------------------------------------------------

export async function createFindingWorkflowTask(
  client: SessionQueryClient,
  runId: string,
  input: AiFindingWorkflowCreateInput,
): Promise<{ ok: true; workflowTaskId: string; linkId: string }> {
  const parsed = aiFindingWorkflowCreateSchema.parse(input);
  try {
    const result = await client.query<{ link: unknown }>(
      `SELECT bomi.create_ai_finding_workflow_task($1::uuid, $2::int, $3) AS link`,
      [runId, parsed.findingIndex, parsed.title ?? null],
    );
    const raw = result.rows[0]?.link;
    const record =
      typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
    const workflowTaskId =
      record && typeof record.workflow_task_id === "string" ? record.workflow_task_id : null;
    const linkId = record && typeof record.link_id === "string" ? record.link_id : null;
    if (!workflowTaskId || !linkId) {
      throw new ApiException(403, "permission_denied", "You cannot send this finding to workflow.");
    }
    return { ok: true, workflowTaskId, linkId };
  } catch (error) {
    mapGovernanceError(error, {
      permissionMessage:
        "You need permission to send AI findings to workflow and permission to submit workflow tasks at this level.",
      conflictCode: "ai_finding_already_submitted",
      conflictMessage: "This finding has already been sent to workflow.",
      invalidCode: "ai_finding_not_ready",
      invalidMessage:
        "Only a recommendation from a succeeded analysis with an accepted human review can be sent to workflow.",
    });
  }
}
