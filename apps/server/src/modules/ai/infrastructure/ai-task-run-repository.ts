import { randomUUID } from "node:crypto";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { decryptProviderApiKey, type AiExecutionTarget } from "../application/provider-connections";
import type { AnalysisScopeType, AiTaskDefinition } from "../application/task-catalogue";
import {
  ContextPermissionError,
  ContextResponseError,
  loadAiTaskContextFromWorkerRpc,
} from "../application/task-context";
import {
  AiTaskRunLeaseLostError,
  type AiTaskRunAbandonedAttempt,
  type AiTaskRunClaim,
  type AiTaskRunCompletion,
  type AiTaskRunFailure,
  type AiTaskRunPreparedInput,
  type AiTaskRunUsage,
  type AiTaskRunWorkerRepository,
} from "../application/task-run-executor";

export interface AiWorkerDatabaseConnection {
  client: SessionQueryClient;
  release(destroy?: boolean): void;
}

export interface AiWorkerDatabase {
  acquire(): Promise<AiWorkerDatabaseConnection>;
}

export class AiTaskRunCompletionRejectedError extends Error {
  constructor() {
    super("The AI task run completion was rejected by validation.");
    this.name = "AiTaskRunCompletionRejectedError";
  }
}

export class AiTaskRunFailureRejectedError extends Error {
  constructor() {
    super("The AI task run failure record was rejected by validation.");
    this.name = "AiTaskRunFailureRejectedError";
  }
}

function codedError(code: string, cause?: unknown): Error {
  return Object.assign(new Error(code), { code }, cause ? { cause } : {});
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.toLowerCase();
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message?: unknown }).message).toLowerCase();
  }
  return "";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseClaimedParameters(value: unknown): AiTaskRunClaim["parameters"] | null {
  const record = asRecord(value);
  if (!record) return null;
  const periodDays = asFiniteNumber(record.periodDays);
  const maxRecords = asFiniteNumber(record.maxRecords);
  if (
    periodDays === null ||
    !Number.isInteger(periodDays) ||
    maxRecords === null ||
    !Number.isInteger(maxRecords)
  ) {
    return null;
  }
  const focus = record.focus;
  if (focus !== undefined && typeof focus !== "string") return null;
  return {
    periodDays,
    maxRecords,
    ...(typeof focus === "string" ? { focus } : {}),
  };
}

function parseWorkerTarget(value: unknown): AiExecutionTarget | null {
  const record = asRecord(value);
  if (!record) return null;
  const credential = asRecord(record.credential);
  if (!credential) return null;
  const modelId = asString(record.model_id);
  const connectionId = asString(record.connection_id);
  const providerKey = asString(record.provider_key);
  const ownership = asString(record.ownership);
  const endpointUrl = asString(record.endpoint_url);
  const modelKey = asString(record.model_key);
  const maxOutputTokens = asFiniteNumber(record.max_output_tokens);
  const inputCost = asFiniteNumber(record.input_cost_per_million_usd);
  const outputCost = asFiniteNumber(record.output_cost_per_million_usd);
  const keyVersion = asFiniteNumber(credential.key_version);
  const ciphertext = asString(credential.ciphertext);
  const iv = asString(credential.iv);
  const tag = asString(credential.tag);
  const fingerprint = asString(credential.fingerprint);
  if (
    !modelId ||
    !connectionId ||
    !providerKey ||
    (ownership !== "business_owned" && ownership !== "platform_managed") ||
    !endpointUrl ||
    !modelKey ||
    maxOutputTokens === null ||
    inputCost === null ||
    outputCost === null ||
    keyVersion === null ||
    !Number.isInteger(keyVersion) ||
    !ciphertext ||
    !iv ||
    !tag ||
    !fingerprint ||
    !Array.isArray(record.model_allowlist) ||
    !Array.isArray(record.capabilities)
  ) {
    return null;
  }
  const network = asRecord(record.network_settings) ?? {};
  return {
    modelId,
    connectionId,
    providerKey: providerKey as AiExecutionTarget["providerKey"],
    ownership,
    endpointUrl,
    modelAllowlist: record.model_allowlist.map((entry) => String(entry)),
    networkSettings: network as AiExecutionTarget["networkSettings"],
    modelKey,
    capabilities: record.capabilities.map((entry) => String(entry)),
    maxOutputTokens,
    inputCostPerMillionUsd: inputCost,
    outputCostPerMillionUsd: outputCost,
    credential: {
      ciphertext,
      iv,
      tag,
      keyVersion,
      fingerprint,
    },
  };
}

/**
 * Durable PostgreSQL adapter for the reusable AI task worker.
 *
 * Every step runs in a short transaction through the dedicated worker login,
 * sets LOCAL ROLE bomi_ai_task_worker (the login role is NOINHERIT) and the
 * run's tenant/requester context, and calls only SECURITY DEFINER RPCs. The
 * worker role has no table privileges and no transaction is held during
 * outbound provider I/O.
 */
export class PostgresAiTaskRunRepository implements AiTaskRunWorkerRepository {
  constructor(private readonly database: AiWorkerDatabase) {}

  async claimNext(workerId: string, leaseSeconds: number): Promise<AiTaskRunClaim | null> {
    const connection = await this.database.acquire();
    let destroy = false;
    try {
      await connection.client.query("BEGIN");
      await connection.client.query("SET LOCAL ROLE bomi_ai_task_worker");
      const result = await connection.client.query<Record<string, unknown>>(
        `SELECT * FROM bomi.claim_ai_task_run($1, $2::int)`,
        [workerId, leaseSeconds],
      );
      await connection.client.query("COMMIT");
      const row = result.rows[0];
      if (!row || !row.claimed_run_id) return null;
      const runId = asString(row.claimed_run_id);
      const tenantId = asString(row.claimed_tenant_id);
      const ownerUserAccountId = asString(row.claimed_owner_user_account_id);
      const taskKey = asString(row.claimed_task_key);
      const modelId = asString(row.claimed_model_id);
      const scopeType = asString(row.claimed_scope_type);
      const scopeId = asString(row.claimed_scope_id);
      const leaseToken = asString(row.claimed_lease_token);
      const taskVersion = asFiniteNumber(row.claimed_task_version);
      const attempt = asFiniteNumber(row.claimed_attempt);
      const maxAttempts = asFiniteNumber(row.claimed_max_attempts);
      const parameters = parseClaimedParameters(row.claimed_parameters);
      if (
        !runId ||
        !tenantId ||
        !ownerUserAccountId ||
        !taskKey ||
        !modelId ||
        !scopeType ||
        !scopeId ||
        !leaseToken ||
        taskVersion === null ||
        attempt === null ||
        maxAttempts === null ||
        !parameters
      ) {
        throw codedError("claim_invalid");
      }
      return {
        runId,
        tenantId,
        ownerUserAccountId,
        taskKey: taskKey as AiTaskRunClaim["taskKey"],
        taskVersion,
        modelId,
        scopeType: scopeType as AiTaskRunClaim["scopeType"],
        scopeId,
        parameters,
        attempt,
        maxAttempts,
        leaseToken,
      };
    } catch (error) {
      destroy = true;
      try {
        await connection.client.query("ROLLBACK");
      } catch {
        // Connection will be destroyed.
      }
      throw error;
    } finally {
      connection.release(destroy);
    }
  }

  async loadAuthorisedInput(
    claim: AiTaskRunClaim,
    definition: AiTaskDefinition,
  ): Promise<AiTaskRunPreparedInput> {
    let loaded: {
      context: Awaited<ReturnType<typeof loadAiTaskContextFromWorkerRpc>>;
      target: AiExecutionTarget;
    };
    try {
      loaded = await this.withRunContext(claim, async (client) => {
        const context = await loadAiTaskContextFromWorkerRpc(client, {
          runId: claim.runId,
          leaseToken: claim.leaseToken,
          definition,
          scopeType: claim.scopeType as AnalysisScopeType,
          scopeId: claim.scopeId,
          parameters: claim.parameters,
          citationId: () => randomUUID(),
        });
        const targetResult = await client.query<{ target: unknown }>(
          `SELECT bomi.read_ai_execution_target($1::uuid, $2, $3::uuid) AS target`,
          [claim.modelId, claim.scopeType, claim.scopeId],
        );
        const target = parseWorkerTarget(targetResult.rows[0]?.target);
        if (!target) throw codedError("credential_unavailable");
        return { context, target };
      });
    } catch (error) {
      throw this.mapContextLoadError(error);
    }
    let apiKey: string;
    try {
      apiKey = decryptProviderApiKey(loaded.target.credential, {
        tenantId: claim.tenantId,
        connectionId: loaded.target.connectionId,
      });
    } catch {
      throw codedError("credential_unavailable");
    }
    return { context: loaded.context, target: loaded.target, apiKey };
  }

  async recordContext(
    claim: AiTaskRunClaim,
    manifest: NonNullable<AiTaskRunPreparedInput["context"]["manifest"]>,
  ): Promise<boolean> {
    return this.withRunContext(claim, async (client) => {
      const result = await client.query<{ recorded: boolean }>(
        `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb) AS recorded`,
        [claim.runId, claim.leaseToken, JSON.stringify(manifest)],
      );
      return result.rows[0]?.recorded === true;
    });
  }

  async renewLease(claim: AiTaskRunClaim, leaseSeconds: number): Promise<boolean> {
    return this.withRunContext(claim, async (client) => {
      const result = await client.query<{ renewed: boolean }>(
        `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, $3::int) AS renewed`,
        [claim.runId, claim.leaseToken, leaseSeconds],
      );
      return result.rows[0]?.renewed === true;
    });
  }

  async isCancelRequested(claim: AiTaskRunClaim): Promise<boolean> {
    try {
      return await this.withRunContext(claim, async (client) => {
        const result = await client.query<{ cancelled: boolean }>(
          `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid) AS cancelled`,
          [claim.runId, claim.leaseToken],
        );
        return result.rows[0]?.cancelled === true;
      });
    } catch (error) {
      if (errorCode(error) === "42501") {
        if (errorMessage(error).includes("lease")) throw new AiTaskRunLeaseLostError();
        throw codedError("worker_context_unavailable", error);
      }
      throw error;
    }
  }

  async complete(
    claim: AiTaskRunClaim,
    completion: AiTaskRunCompletion,
  ): Promise<"succeeded" | "cancelled"> {
    try {
      return await this.withRunContext(claim, async (client) => {
        const result = await client.query<{ resulting_status: string }>(
          `SELECT bomi.complete_ai_task_run(
             $1::uuid, $2::uuid, $3::jsonb, $4::jsonb, $5, $6::int, $7::int, $8::int,
             $9::int, $10::numeric, $11::numeric
           ) AS resulting_status`,
          [
            claim.runId,
            claim.leaseToken,
            JSON.stringify(completion.output),
            JSON.stringify(completion.citations),
            completion.providerRequestId,
            completion.usage.inputTokens,
            completion.usage.outputTokens,
            completion.usage.cachedInputTokens,
            completion.usage.totalTokens,
            completion.usage.estimatedCostUsd,
            completion.usage.providerReportedCostUsd,
          ],
        );
        const status = result.rows[0]?.resulting_status;
        if (status !== "succeeded" && status !== "cancelled") {
          throw new AiTaskRunCompletionRejectedError();
        }
        return status;
      });
    } catch (error) {
      if (error instanceof AiTaskRunCompletionRejectedError) throw error;
      if (error instanceof AiTaskRunLeaseLostError) throw error;
      const code = errorCode(error);
      if (code === "42501") throw new AiTaskRunLeaseLostError();
      if (code === "23514" || code === "22P02" || code === "22023") {
        throw new AiTaskRunCompletionRejectedError();
      }
      throw error;
    }
  }

  async fail(
    claim: AiTaskRunClaim,
    failure: AiTaskRunFailure,
  ): Promise<"queued" | "failed" | "cancelled"> {
    try {
      return await this.withRunContext(claim, async (client) => {
        const result = await client.query<{ resulting_status: string }>(
          `SELECT bomi.record_ai_task_run_failure(
             $1::uuid, $2::uuid, $3, $4::boolean, $5::int,
             $6::int, $7::int, $8::int, $9::int, $10::numeric, $11::numeric
           ) AS resulting_status`,
          [
            claim.runId,
            claim.leaseToken,
            failure.errorCode,
            failure.retryable,
            failure.retryAfterSeconds ?? 0,
            failure.usage?.inputTokens ?? null,
            failure.usage?.outputTokens ?? null,
            failure.usage?.cachedInputTokens ?? null,
            failure.usage?.totalTokens ?? null,
            failure.usage?.estimatedCostUsd ?? null,
            failure.usage?.providerReportedCostUsd ?? null,
          ],
        );
        const status = result.rows[0]?.resulting_status;
        if (status !== "queued" && status !== "failed" && status !== "cancelled") {
          throw new Error("Unexpected AI task failure status.");
        }
        return status;
      });
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) throw error;
      const code = errorCode(error);
      if (code === "42501") {
        if (errorMessage(error).includes("lease")) throw new AiTaskRunLeaseLostError();
        throw error;
      }
      if (code === "23514" || code === "22P02" || code === "22023") {
        throw new AiTaskRunFailureRejectedError();
      }
      throw error;
    }
  }

  async recordAbandonedAttempt(
    claim: AiTaskRunClaim,
    attempt: AiTaskRunAbandonedAttempt,
  ): Promise<boolean> {
    const usage: Partial<AiTaskRunUsage> = attempt.usage ?? {};
    try {
      return await this.withRunContext(claim, async (client) => {
        const result = await client.query<{ recorded: boolean }>(
          `SELECT bomi.record_ai_task_run_abandoned_attempt(
             $1::uuid, $2::int, $3, $4::int, $5::int, $6::int, $7::int,
             $8::numeric, $9::numeric
           ) AS recorded`,
          [
            claim.runId,
            attempt.attemptNumber,
            attempt.failureCode,
            usage.inputTokens ?? null,
            usage.outputTokens ?? null,
            usage.cachedInputTokens ?? null,
            usage.totalTokens ?? null,
            usage.estimatedCostUsd ?? null,
            usage.providerReportedCostUsd ?? null,
          ],
        );
        return result.rows[0]?.recorded === true;
      });
    } catch (error) {
      if (errorCode(error) === "42501") {
        if (errorMessage(error).includes("lease")) return false;
        return false;
      }
      throw error;
    }
  }

  private mapContextLoadError(error: unknown): Error {
    if (
      error instanceof Error &&
      (error.name === "AiTaskRunLeaseLostError" ||
        error.name === "ContextPermissionError" ||
        error.name === "ContextResponseError")
    ) {
      return error;
    }
    if (error instanceof AiTaskRunLeaseLostError) return error;
    if (error instanceof ContextPermissionError) return error;
    if (error instanceof ContextResponseError) return codedError("context_denied", error);
    const code = errorCode(error);
    const message = errorMessage(error);
    if (code === "context_denied" || code === "context_unavailable" || code === "context_invalid") {
      return error instanceof Error ? error : codedError(code, error);
    }
    if (code === "credential_unavailable" || code === "task_scope_not_supported") {
      return codedError(code, error);
    }
    if (code === "42501") {
      if (message.includes("lease was lost")) return new AiTaskRunLeaseLostError();
      if (message.includes("module permission")) return codedError("context_denied", error);
      if (message.includes("ai task execution is not granted")) {
        return codedError("context_denied", error);
      }
      return codedError("context_unavailable", error);
    }
    if (code === "23514" || code === "22P02" || code === "22023") {
      return codedError("context_denied", error);
    }
    if (code === "P0002") return codedError("context_denied", error);
    if (code === "42501" || code === "57014" || code?.startsWith("08") || code?.startsWith("53")) {
      return codedError("context_unavailable", error);
    }
    return codedError("context_unavailable", error);
  }

  private async withRunContext<T>(
    claim: AiTaskRunClaim,
    work: (client: SessionQueryClient) => Promise<T>,
  ): Promise<T> {
    const connection = await this.database.acquire();
    let destroy = false;
    try {
      await connection.client.query("BEGIN");
      await connection.client.query("SET LOCAL ROLE bomi_ai_task_worker");
      await connection.client.query("SELECT set_config('bomi.tenant_id', $1, true)", [
        claim.tenantId,
      ]);
      await connection.client.query("SELECT set_config('bomi.user_account_id', $1, true)", [
        claim.ownerUserAccountId,
      ]);
      const result = await work(connection.client);
      await connection.client.query("COMMIT");
      return result;
    } catch (error) {
      destroy = true;
      try {
        await connection.client.query("ROLLBACK");
      } catch {
        // Connection will be destroyed.
      }
      throw error;
    } finally {
      connection.release(destroy);
    }
  }
}
