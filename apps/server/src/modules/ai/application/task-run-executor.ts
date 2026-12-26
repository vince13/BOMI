import { aiTaskOutputSchema, type AiTaskKey, type AiTaskOutput } from "@bomi/validation";
import type { AiTaskDefinition } from "./task-catalogue";
import { buildTaskPrompt, type AiTaskContext, type AiTaskContextManifest } from "./task-context";
import type { AiExecutionTarget } from "./provider-connections";
import type { AiProviderGatewayError } from "./provider-gateway";

export interface AiTaskRunClaim {
  runId: string;
  tenantId: string;
  ownerUserAccountId: string;
  taskKey: AiTaskKey;
  taskVersion: number;
  modelId: string;
  scopeType: "legal_entity" | "business" | "brand" | "branch" | "location";
  scopeId: string;
  parameters: { periodDays: number; maxRecords: number; focus?: string };
  attempt: number;
  maxAttempts: number;
  leaseToken: string;
}

export interface SuppliedCitation {
  citationId: string;
  sourceModule: string;
  sourceKind: string;
  sourceTable: string;
  sourceId: string;
  record: Record<string, unknown>;
}

export type AiTaskRunEstimatedCostStatus = "complete" | "incomplete" | "unavailable";

export interface AiTaskRunUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  cachedInputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  providerReportedCostUsd: number | null;
  estimatedCostStatus: AiTaskRunEstimatedCostStatus;
}

export interface AiTaskRunCompletion {
  output: AiTaskOutput;
  citations: readonly SuppliedCitation[];
  providerRequestId: string | null;
  usage: AiTaskRunUsage;
}

export interface AiTaskRunFailure {
  errorCode: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  /** Complete usage snapshot when a provider response was received, even on invalid output. */
  usage?: AiTaskRunUsage;
}

export interface AiTaskRunAbandonedAttempt {
  attemptNumber: number;
  failureCode: string;
  usage?: AiTaskRunUsage;
}

export interface AiTaskRunPreparedInput {
  context: AiTaskContext;
  target: AiExecutionTarget;
  apiKey: string;
}

export interface AiTaskRunWorkerRepository {
  claimNext(workerId: string, leaseSeconds: number): Promise<AiTaskRunClaim | null>;
  loadAuthorisedInput(
    claim: AiTaskRunClaim,
    definition: AiTaskDefinition,
  ): Promise<AiTaskRunPreparedInput>;
  recordContext(claim: AiTaskRunClaim, manifest: AiTaskContextManifest): Promise<boolean>;
  renewLease(claim: AiTaskRunClaim, leaseSeconds: number): Promise<boolean>;
  isCancelRequested(claim: AiTaskRunClaim): Promise<boolean>;
  complete(
    claim: AiTaskRunClaim,
    completion: AiTaskRunCompletion,
  ): Promise<"succeeded" | "cancelled">;
  fail(
    claim: AiTaskRunClaim,
    failure: AiTaskRunFailure,
  ): Promise<"queued" | "failed" | "cancelled">;
  recordAbandonedAttempt(
    claim: AiTaskRunClaim,
    attempt: AiTaskRunAbandonedAttempt,
  ): Promise<boolean>;
}

export class AiTaskRunLeaseLostError extends Error {
  constructor() {
    super("AI task run lease was lost.");
    this.name = "AiTaskRunLeaseLostError";
  }
}

export class AiTaskRunUsageError extends Error {
  readonly code = "provider_usage_invalid";
  constructor() {
    super("Provider usage accounting is invalid.");
    this.name = "AiTaskRunUsageError";
  }
}

export interface AiTaskRunExecutorDependencies {
  repository: AiTaskRunWorkerRepository;
  gateway: {
    complete(input: {
      connection: {
        id: string;
        providerKey: AiExecutionTarget["providerKey"];
        endpointUrl: string;
        modelAllowlist: readonly string[];
        network?: AiExecutionTarget["networkSettings"];
        ownership: AiExecutionTarget["ownership"];
      };
      apiKey: string;
      request: {
        model: string;
        systemPrompt: string;
        userPrompt: string;
        maxOutputTokens: number;
        temperature?: number;
        timeoutMs?: number;
      };
      signal?: AbortSignal;
    }): Promise<{
      content: string;
      usage: {
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
        cachedInputTokens?: number;
        providerReportedCostUsd?: number;
      };
      providerRequestId?: string;
    }>;
  };
  findDefinition: (key: string) => AiTaskDefinition | undefined;
  now?: () => Date;
  defaultLeaseSeconds?: number;
  heartbeatIntervalMs?: number;
}

export type AiTaskRunExecutionOutcome =
  "idle" | "succeeded" | "cancelled" | "retry" | "failed" | "lease_lost";

const DEFAULT_LEASE_SECONDS = 60;
const MAX_TOKEN_COUNT = 1_000_000_000;
const MAX_COST_USD = 1_000_000;
const MAX_MODEL_COST_PER_MILLION_USD = 10_000;
const MAX_CONFIGURED_TIMEOUT_MS = 60_000;
const MIN_CONFIGURED_TIMEOUT_MS = 1_000;

function roundUsd(value: number): number {
  return Math.round(value * 100_000_000) / 100_000_000;
}

function optionalToken(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_TOKEN_COUNT
  ) {
    throw new AiTaskRunUsageError();
  }
  return value;
}

function optionalCost(value: unknown, max: number): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) {
    throw new AiTaskRunUsageError();
  }
  return roundUsd(value);
}

export function estimateTaskRunUsage(input: {
  providerUsage: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    cachedInputTokens?: number;
    providerReportedCostUsd?: number;
  };
  inputCostPerMillionUsd: number;
  outputCostPerMillionUsd: number;
}): AiTaskRunUsage {
  const inputTokens = optionalToken(input.providerUsage.inputTokens);
  const outputTokens = optionalToken(input.providerUsage.outputTokens);
  const cachedInputTokens = optionalToken(input.providerUsage.cachedInputTokens);
  const totalTokens = optionalToken(input.providerUsage.totalTokens);
  const providerReportedCostUsd = optionalCost(
    input.providerUsage.providerReportedCostUsd,
    MAX_COST_USD,
  );
  if (cachedInputTokens !== null) {
    if (inputTokens === null || cachedInputTokens > inputTokens) {
      throw new AiTaskRunUsageError();
    }
  }
  if (totalTokens !== null) {
    const hasInput = inputTokens !== null;
    const hasOutput = outputTokens !== null;
    if (hasInput !== hasOutput) throw new AiTaskRunUsageError();
    if (hasInput && hasOutput && totalTokens !== inputTokens + outputTokens) {
      throw new AiTaskRunUsageError();
    }
  }
  const inputRate = optionalCost(input.inputCostPerMillionUsd, MAX_MODEL_COST_PER_MILLION_USD);
  const outputRate = optionalCost(input.outputCostPerMillionUsd, MAX_MODEL_COST_PER_MILLION_USD);
  let estimatedCostUsd: number | null = null;
  if (inputTokens !== null && outputTokens !== null) {
    if (inputRate === null || outputRate === null) throw new AiTaskRunUsageError();
    const computed =
      (inputTokens / 1_000_000) * inputRate + (outputTokens / 1_000_000) * outputRate;
    if (!Number.isFinite(computed) || computed < 0 || computed > MAX_COST_USD) {
      throw new AiTaskRunUsageError();
    }
    estimatedCostUsd = roundUsd(computed);
  }
  const hasAnyUsage =
    inputTokens !== null ||
    outputTokens !== null ||
    cachedInputTokens !== null ||
    totalTokens !== null ||
    estimatedCostUsd !== null ||
    providerReportedCostUsd !== null;
  const estimatedCostStatus: AiTaskRunEstimatedCostStatus =
    inputTokens !== null && outputTokens !== null && estimatedCostUsd !== null
      ? "complete"
      : hasAnyUsage
        ? "incomplete"
        : "unavailable";
  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    totalTokens,
    estimatedCostUsd,
    providerReportedCostUsd,
    estimatedCostStatus,
  };
}

/**
 * Parses the model content as a single JSON object. Markdown fences are
 * tolerated because they carry no authority; the parsed value is always
 * validated against the strict output schema and supplied citation ids.
 */
export function parseStructuredOutput(content: string): unknown {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  if (!candidate.startsWith("{") || !candidate.endsWith("}")) {
    throw new Error("output_not_json_object");
  }
  return JSON.parse(candidate) as unknown;
}

export function collectOutputCitationIds(output: AiTaskOutput): string[] {
  const ids: string[] = [];
  for (const statement of output.observations) ids.push(...statement.citationIds);
  for (const statement of output.inferences) ids.push(...statement.citationIds);
  for (const statement of output.recommendations) ids.push(...statement.citationIds);
  return ids;
}

export function validateOutputAgainstSuppliedCitations(
  output: AiTaskOutput,
  supplied: readonly { citationId: string }[],
): { ok: true } | { ok: false; unsuppliedCount: number } {
  const suppliedIds = new Set(supplied.map((entry) => entry.citationId));
  const citedIds = collectOutputCitationIds(output);
  if (citedIds.length === 0) return { ok: false, unsuppliedCount: 0 };
  const unsupplied = citedIds.filter((id) => !suppliedIds.has(id));
  if (unsupplied.length > 0) return { ok: false, unsuppliedCount: unsupplied.length };
  return { ok: true };
}

function isCompletionRejected(error: unknown): boolean {
  return error instanceof Error && error.name === "AiTaskRunCompletionRejectedError";
}

function errorCode(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const value = (error as { code?: unknown }).code;
    if (typeof value === "string" && value.length > 0) return value;
  }
  return fallback;
}

function configuredTimeoutMs(network: AiExecutionTarget["networkSettings"]): number | undefined {
  const value = network.timeoutMs;
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const rounded = Math.trunc(value);
  if (rounded < MIN_CONFIGURED_TIMEOUT_MS || rounded > MAX_CONFIGURED_TIMEOUT_MS) return undefined;
  return rounded;
}

/**
 * Provider-independent durable execution step for one claimed run.
 * Holds no database transaction during provider I/O, renews its lease
 * immediately and on heartbeat, distinguishes transient database failures
 * from confirmed lease loss, persists the exact context manifest, validates
 * output/citations, and records usage/cost on every post-response path.
 */
export class AiTaskRunExecutor {
  constructor(private readonly dependencies: AiTaskRunExecutorDependencies) {}

  async processNext(workerId: string): Promise<AiTaskRunExecutionOutcome> {
    const claim = await this.dependencies.repository.claimNext(
      workerId,
      this.dependencies.defaultLeaseSeconds ?? DEFAULT_LEASE_SECONDS,
    );
    if (!claim) return "idle";
    return this.processClaim(claim);
  }

  async processClaim(claim: AiTaskRunClaim): Promise<AiTaskRunExecutionOutcome> {
    const { repository, gateway, findDefinition } = this.dependencies;
    const leaseSeconds = this.dependencies.defaultLeaseSeconds ?? DEFAULT_LEASE_SECONDS;
    const initialRenew = await this.renewLeaseNow(claim, leaseSeconds);
    if (initialRenew === "lost") return "lease_lost";

    const definition = findDefinition(claim.taskKey);
    if (!definition || definition.version !== claim.taskVersion) {
      return this.failSafely(claim, {
        errorCode: "task_definition_unavailable",
        retryable: false,
      });
    }

    let cancelRequested: boolean;
    try {
      cancelRequested = await repository.isCancelRequested(claim);
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) return "lease_lost";
      throw error;
    }
    if (cancelRequested) {
      return this.failSafely(claim, { errorCode: "cancelled", retryable: false });
    }

    let prepared: AiTaskRunPreparedInput;
    try {
      prepared = await repository.loadAuthorisedInput(claim, definition);
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) return "lease_lost";
      const code = errorCode(error, "context_unavailable");
      if (code === "context_unavailable") {
        return this.failSafely(claim, {
          errorCode: "context_unavailable",
          retryable: true,
          retryAfterSeconds: Math.min(60, 2 ** Math.min(claim.attempt, 5)),
        });
      }
      const safeCode =
        code === "task_scope_not_supported" || code === "credential_unavailable"
          ? code
          : "context_denied";
      return this.failSafely(claim, { errorCode: safeCode, retryable: false });
    }

    if (prepared.context.records.length === 0) {
      return this.failSafely(claim, { errorCode: "context_empty", retryable: false });
    }
    if (!prepared.apiKey) {
      return this.failSafely(claim, { errorCode: "credential_unavailable", retryable: false });
    }

    const prompt = buildTaskPrompt({
      definition,
      parameters: claim.parameters,
      context: prepared.context,
    });

    try {
      const recorded = await repository.recordContext(claim, prepared.context.manifest);
      if (!recorded) return "lease_lost";
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) return "lease_lost";
      if (errorCode(error, "") === "23514") {
        return this.failSafely(claim, {
          errorCode: "context_manifest_invalid",
          retryable: false,
        });
      }
      return this.failSafely(claim, {
        errorCode: "context_unavailable",
        retryable: true,
        retryAfterSeconds: Math.min(60, 2 ** Math.min(claim.attempt, 5)),
      });
    }

    const postContextRenew = await this.renewLeaseNow(claim, leaseSeconds);
    if (postContextRenew === "lost") return "lease_lost";

    const controller = new AbortController();
    const heartbeatMs =
      this.dependencies.heartbeatIntervalMs ?? Math.max(100, Math.floor((leaseSeconds * 1000) / 3));
    let abortBecause: "cancelled" | "lease_lost" | null = null;
    let heartbeatInFlight = false;
    const heartbeat = async (): Promise<void> => {
      if (heartbeatInFlight || controller.signal.aborted) return;
      heartbeatInFlight = true;
      try {
        let renewed: boolean;
        try {
          renewed = await repository.renewLease(claim, leaseSeconds);
        } catch (error) {
          if (error instanceof AiTaskRunLeaseLostError) {
            abortBecause = "lease_lost";
            controller.abort();
            return;
          }
          // Transient database failure: do not treat it as confirmed lease loss.
          return;
        }
        if (!renewed) {
          abortBecause = "lease_lost";
          controller.abort();
          return;
        }
        let cancel: boolean;
        try {
          cancel = await repository.isCancelRequested(claim);
        } catch (error) {
          if (error instanceof AiTaskRunLeaseLostError) {
            abortBecause = "lease_lost";
            controller.abort();
            return;
          }
          // Lease was renewed; retry cancellation observation on the next tick.
          return;
        }
        if (cancel) {
          abortBecause = "cancelled";
          controller.abort();
        }
      } finally {
        heartbeatInFlight = false;
      }
    };
    const timer = setInterval(() => {
      void heartbeat();
    }, heartbeatMs);
    if (typeof timer.unref === "function") timer.unref();

    const timeoutMs = configuredTimeoutMs(prepared.target.networkSettings);
    try {
      let response: Awaited<ReturnType<typeof gateway.complete>>;
      try {
        response = await gateway.complete({
          connection: {
            id: prepared.target.connectionId,
            providerKey: prepared.target.providerKey,
            endpointUrl: prepared.target.endpointUrl,
            modelAllowlist: prepared.target.modelAllowlist,
            network: prepared.target.networkSettings,
            ownership: prepared.target.ownership,
          },
          apiKey: prepared.apiKey,
          request: {
            model: prepared.target.modelKey,
            systemPrompt: prompt.systemPrompt,
            userPrompt: prompt.userPrompt,
            maxOutputTokens: Math.min(definition.maxOutputTokens, prepared.target.maxOutputTokens),
            temperature: definition.temperature,
            ...(timeoutMs !== undefined ? { timeoutMs } : {}),
          },
          signal: controller.signal,
        });
      } catch (error) {
        if (abortBecause === "lease_lost") {
          await this.recordAbandonedAttempt(claim, claim.attempt, "lease_lost");
          return "lease_lost";
        }
        if (abortBecause === "cancelled") {
          return await this.failSafely(claim, { errorCode: "cancelled", retryable: false });
        }
        const gatewayError = error as Partial<AiProviderGatewayError> | undefined;
        const rawCode =
          typeof gatewayError?.code === "string" ? gatewayError.code : "provider_network_error";
        const code = /^[a-z0-9_]{1,80}$/.test(rawCode) ? rawCode : "provider_network_error";
        const retryable = gatewayError?.retryable === true;
        return await this.failSafely(claim, {
          errorCode: code,
          retryable,
          ...(retryable
            ? { retryAfterSeconds: Math.min(60, 2 ** Math.min(claim.attempt, 5)) }
            : {}),
        });
      }

      let usage: AiTaskRunUsage;
      try {
        usage = estimateTaskRunUsage({
          providerUsage: response.usage ?? {},
          inputCostPerMillionUsd: prepared.target.inputCostPerMillionUsd,
          outputCostPerMillionUsd: prepared.target.outputCostPerMillionUsd,
        });
      } catch {
        return await this.failSafely(claim, {
          errorCode: "provider_usage_invalid",
          retryable: false,
        });
      }

      if (abortBecause === "lease_lost") {
        await this.recordAbandonedAttempt(claim, claim.attempt, "lease_lost", usage);
        return "lease_lost";
      }

      let output: AiTaskOutput;
      try {
        const parsed = parseStructuredOutput(response.content);
        const validated = aiTaskOutputSchema.safeParse(parsed);
        if (!validated.success) {
          return await this.failSafely(claim, {
            errorCode: "output_schema_invalid",
            retryable: false,
            usage,
          });
        }
        output = validated.data;
      } catch {
        return await this.failSafely(claim, {
          errorCode: "output_not_json",
          retryable: false,
          usage,
        });
      }

      const citationCheck = validateOutputAgainstSuppliedCitations(
        output,
        prepared.context.records,
      );
      if (!citationCheck.ok) {
        return await this.failSafely(claim, {
          errorCode: "citations_not_supplied",
          retryable: false,
          usage,
        });
      }

      const providerRequestId =
        typeof response.providerRequestId === "string" && response.providerRequestId.length > 0
          ? response.providerRequestId
          : null;
      try {
        return await repository.complete(claim, {
          output,
          citations: prepared.context.records.map((entry) => ({
            citationId: entry.citationId,
            sourceModule: entry.sourceModule,
            sourceKind: entry.sourceKind,
            sourceTable: entry.sourceTable,
            sourceId: entry.sourceId,
            record: entry.record,
          })),
          providerRequestId,
          usage,
        });
      } catch (error) {
        if (error instanceof AiTaskRunLeaseLostError) {
          await this.recordAbandonedAttempt(claim, claim.attempt, "lease_lost", usage);
          return "lease_lost";
        }
        if (isCompletionRejected(error)) {
          return await this.failSafely(claim, {
            errorCode: "completion_rejected",
            retryable: false,
            usage,
          });
        }
        return await this.failSafely(claim, {
          errorCode: "completion_unavailable",
          retryable: false,
          usage,
        });
      }
    } finally {
      clearInterval(timer);
    }
  }

  private async renewLeaseNow(claim: AiTaskRunClaim, leaseSeconds: number): Promise<"ok" | "lost"> {
    try {
      const renewed = await this.dependencies.repository.renewLease(claim, leaseSeconds);
      return renewed ? "ok" : "lost";
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) return "lost";
      throw error;
    }
  }

  private async recordAbandonedAttempt(
    claim: AiTaskRunClaim,
    attemptNumber: number,
    failureCode: string,
    usage?: AiTaskRunUsage,
  ): Promise<void> {
    try {
      await this.dependencies.repository.recordAbandonedAttempt(claim, {
        attemptNumber,
        failureCode,
        ...(usage ? { usage } : {}),
      });
    } catch {
      // The stale lease token cannot be used again; best-effort accounting only.
    }
  }

  private async failSafely(
    claim: AiTaskRunClaim,
    failure: AiTaskRunFailure,
  ): Promise<AiTaskRunExecutionOutcome> {
    try {
      const status = await this.dependencies.repository.fail(claim, failure);
      if (status === "queued") return "retry";
      if (status === "cancelled") return "cancelled";
      return "failed";
    } catch (error) {
      if (error instanceof AiTaskRunLeaseLostError) {
        if (failure.usage) {
          await this.recordAbandonedAttempt(claim, claim.attempt, failure.errorCode, failure.usage);
        }
        return "lease_lost";
      }
      throw error;
    }
  }
}
