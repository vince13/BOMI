import { findAiTaskDefinition } from "./task-catalogue";
import {
  AiTaskRunExecutor,
  AiTaskRunLeaseLostError,
  type AiTaskRunExecutorDependencies,
  estimateTaskRunUsage,
  parseStructuredOutput,
  validateOutputAgainstSuppliedCitations,
  type AiTaskRunAbandonedAttempt,
  type AiTaskRunClaim,
  type AiTaskRunCompletion,
  type AiTaskRunFailure,
  type AiTaskRunPreparedInput,
  type AiTaskRunWorkerRepository,
} from "./task-run-executor";

const CITATION_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_CITATION_ID = "22222222-2222-4222-8222-222222222222";
const MODEL_ID = "33333333-3333-4333-8333-333333333333";
const RUN_ID = "44444444-4444-4444-8444-444444444444";
const LEASE_TOKEN = "55555555-5555-4555-8555-555555555555";
const TENANT_ID = "66666666-6666-4666-8666-666666666666";
const OWNER_ID = "77777777-7777-4777-8777-777777777777";
const SCOPE_ID = "88888888-8888-4888-8888-888888888888";
const SOURCE_ID = "99999999-9999-4999-8999-999999999999";

const VALID_OUTPUT = {
  summary: "Stock is concentrated in the dry store.",
  observations: [{ text: "Flour has 12 units on hand.", citationIds: [CITATION_ID] }],
  inferences: [],
  recommendations: [
    {
      text: "Review the reorder point for flour.",
      citationIds: [CITATION_ID],
      requiresHumanApproval: true,
    },
  ],
  assumptions: ["No supplier lead times were supplied."],
  uncertainty: "Only records at the selected location were supplied.",
  limitations: ["Movements are limited to the default period."],
};

function makeClaim(overrides: Partial<AiTaskRunClaim> = {}): AiTaskRunClaim {
  return {
    runId: RUN_ID,
    tenantId: TENANT_ID,
    ownerUserAccountId: OWNER_ID,
    taskKey: "inventory",
    taskVersion: 1,
    modelId: MODEL_ID,
    scopeType: "location",
    scopeId: SCOPE_ID,
    parameters: { periodDays: 30, maxRecords: 25 },
    attempt: 1,
    maxAttempts: 3,
    leaseToken: LEASE_TOKEN,
    ...overrides,
  };
}

function makePrepared(): AiTaskRunPreparedInput {
  return {
    context: {
      records: [
        {
          citationId: CITATION_ID,
          sourceModule: "inventory",
          sourceKind: "inventory_item",
          sourceTable: "inventory_items",
          sourceId: SOURCE_ID,
          record: { id: SOURCE_ID, name: "Flour" },
        },
      ],
      manifest: {
        taskKey: "inventory",
        taskVersion: 1,
        scopeType: "location",
        scopeId: SCOPE_ID,
        periodDays: 30,
        generatedAt: "2026-12-26T10:00:00.000Z",
        totalSupplied: 1,
        truncated: false,
        queries: [{ key: "inventory_item", count: 1 }],
      },
    },
    target: {
      modelId: MODEL_ID,
      connectionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      providerKey: "openrouter",
      ownership: "business_owned",
      endpointUrl: "https://openrouter.ai/api/v1",
      modelAllowlist: ["openai/gpt-4.1-mini"],
      networkSettings: {},
      modelKey: "openai/gpt-4.1-mini",
      capabilities: ["structured_output", "analysis", "citations"],
      maxOutputTokens: 2_400,
      inputCostPerMillionUsd: 0.4,
      outputCostPerMillionUsd: 1.6,
      credential: {
        ciphertext: "ciphertext",
        iv: "iv",
        tag: "tag",
        keyVersion: 1,
        fingerprint: "0123456789abcdef",
      },
    },
    apiKey: "sk-or-secret-do-not-log",
  };
}

class FakeRepository implements AiTaskRunWorkerRepository {
  claim: AiTaskRunClaim | null = makeClaim();
  prepared = makePrepared();
  loadInputError: unknown = null;
  cancelRequested = false;
  renewResults: Array<boolean | Error> = [];
  recordContextResult = true;
  recordContextError: unknown = null;
  completeError: unknown = null;
  failError: unknown = null;
  failStatus: "queued" | "failed" | "cancelled" = "failed";
  loaded = 0;
  completions: AiTaskRunCompletion[] = [];
  failures: Array<{ claim: AiTaskRunClaim; failure: AiTaskRunFailure }> = [];
  abandonedAttempts: AiTaskRunAbandonedAttempt[] = [];
  contextsRecorded = 0;
  renewals = 0;
  cancelChecks = 0;

  async claimNext() {
    const claim = this.claim;
    this.claim = null;
    return claim;
  }
  async loadAuthorisedInput() {
    this.loaded += 1;
    if (this.loadInputError) throw this.loadInputError;
    return this.prepared;
  }
  async recordContext() {
    this.contextsRecorded += 1;
    if (this.recordContextError) throw this.recordContextError;
    return this.recordContextResult;
  }
  async renewLease() {
    this.renewals += 1;
    const next = this.renewResults.shift();
    if (next instanceof Error) throw next;
    return next ?? true;
  }
  async isCancelRequested() {
    this.cancelChecks += 1;
    return this.cancelRequested;
  }
  async complete(_claim: AiTaskRunClaim, completion: AiTaskRunCompletion) {
    if (this.completeError) throw this.completeError;
    this.completions.push(completion);
    return "succeeded" as const;
  }
  async fail(claim: AiTaskRunClaim, failure: AiTaskRunFailure) {
    if (this.failError) throw this.failError;
    this.failures.push({ claim, failure });
    return this.failStatus;
  }
  async recordAbandonedAttempt(_claim: AiTaskRunClaim, attempt: AiTaskRunAbandonedAttempt) {
    this.abandonedAttempts.push(attempt);
    return true;
  }
}

type GatewayInput = Parameters<AiTaskRunExecutorDependencies["gateway"]["complete"]>[0];
type GatewayResponse = Awaited<ReturnType<AiTaskRunExecutorDependencies["gateway"]["complete"]>>;

function makeExecutor(
  repository: FakeRepository,
  complete: (input: GatewayInput) => Promise<GatewayResponse>,
  overrides: { heartbeatIntervalMs?: number; defaultLeaseSeconds?: number } = {},
) {
  const calls: GatewayInput[] = [];
  const gateway = makeGateway(async (input) => {
    calls.push(input);
    return complete(input);
  });
  const executor = new AiTaskRunExecutor({
    repository,
    gateway,
    findDefinition: findAiTaskDefinition,
    heartbeatIntervalMs: overrides.heartbeatIntervalMs ?? 60_000,
    defaultLeaseSeconds: overrides.defaultLeaseSeconds ?? 60,
  });
  return { executor, calls };
}

function makeGateway(handler: (input: GatewayInput) => Promise<GatewayResponse>) {
  return { complete: handler };
}

const successResponse = {
  content: JSON.stringify(VALID_OUTPUT),
  usage: {
    inputTokens: 1_000,
    outputTokens: 500,
    totalTokens: 1_500,
    cachedInputTokens: 100,
    providerReportedCostUsd: 0.0011,
  },
  providerRequestId: "req-1",
};

describe("AI task run durable executor", () => {
  it("returns idle when there is no claim", async () => {
    const repository = new FakeRepository();
    repository.claim = null;
    const { executor } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("idle");
  });

  it("executes a claimed run, records context, validates output and captures usage", async () => {
    const repository = new FakeRepository();
    const { executor, calls } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("succeeded");
    expect(repository.contextsRecorded).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.request.model).toBe("openai/gpt-4.1-mini");
    expect(calls[0]?.request.maxOutputTokens).toBe(2_400);
    expect(calls[0]?.request.userPrompt).toContain(CITATION_ID);
    expect(calls[0]?.request.timeoutMs).toBeUndefined();
    expect(repository.completions).toHaveLength(1);
    const completion = repository.completions[0]!;
    expect(completion.output.summary).toContain("Stock");
    expect(completion.citations).toHaveLength(1);
    expect(completion.providerRequestId).toBe("req-1");
    expect(completion.usage).toEqual({
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 100,
      totalTokens: 1_500,
      estimatedCostUsd: 0.0012,
      providerReportedCostUsd: 0.0011,
      estimatedCostStatus: "complete",
    });
  });

  it("passes the configured connection timeout to the gateway", async () => {
    const repository = new FakeRepository();
    repository.prepared = {
      ...makePrepared(),
      target: {
        ...makePrepared().target,
        networkSettings: { timeoutMs: 12_345, maxResponseBytes: 65_536 },
      },
    };
    const { executor, calls } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("succeeded");
    expect(calls[0]?.request.timeoutMs).toBe(12_345);
    expect(repository.completions[0]?.usage.estimatedCostStatus).toBe("complete");
  });

  it("stops before provider call when cancellation was already requested", async () => {
    const repository = new FakeRepository();
    repository.cancelRequested = true;
    repository.failStatus = "cancelled";
    const { executor, calls } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("cancelled");
    expect(calls).toHaveLength(0);
    expect(repository.loaded).toBe(0);
    expect(repository.failures[0]?.failure).toMatchObject({
      errorCode: "cancelled",
      retryable: false,
    });
  });

  it("fails closed when context/credential input is unavailable or empty", async () => {
    const denied = new FakeRepository();
    denied.loadInputError = { code: "permission_denied" };
    const deniedCall = makeExecutor(denied, async () => successResponse);
    await expect(deniedCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(denied.failures[0]?.failure).toMatchObject({
      errorCode: "context_denied",
      retryable: false,
    });

    const noCredential = new FakeRepository();
    noCredential.loadInputError = { code: "credential_unavailable" };
    const credentialCall = makeExecutor(noCredential, async () => successResponse);
    await expect(credentialCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(noCredential.failures[0]?.failure).toMatchObject({
      errorCode: "credential_unavailable",
    });

    const empty = new FakeRepository();
    empty.prepared = {
      ...makePrepared(),
      context: { ...makePrepared().context, records: [] },
    };
    const emptyCall = makeExecutor(empty, async () => successResponse);
    await expect(emptyCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(emptyCall.calls).toHaveLength(0);
    expect(empty.failures[0]?.failure.errorCode).toBe("context_empty");

    const missingKey = new FakeRepository();
    missingKey.prepared = { ...makePrepared(), apiKey: "" };
    const keyCall = makeExecutor(missingKey, async () => successResponse);
    await expect(keyCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(keyCall.calls).toHaveLength(0);
    expect(missingKey.failures[0]?.failure.errorCode).toBe("credential_unavailable");
  });

  it("records the exact context manifest and distinguishes retryable context failures", async () => {
    const stale = new FakeRepository();
    stale.recordContextResult = false;
    const staleCall = makeExecutor(stale, async () => successResponse);
    await expect(staleCall.executor.processNext("worker-1")).resolves.toBe("lease_lost");
    expect(staleCall.calls).toHaveLength(0);

    const transient = new FakeRepository();
    transient.recordContextError = { code: "08006" };
    transient.failStatus = "queued";
    const transientCall = makeExecutor(transient, async () => successResponse);
    await expect(transientCall.executor.processNext("worker-1")).resolves.toBe("retry");
    expect(transient.failures[0]?.failure).toMatchObject({
      errorCode: "context_unavailable",
      retryable: true,
    });
    expect(transientCall.calls).toHaveLength(0);

    const invalid = new FakeRepository();
    invalid.recordContextError = { code: "23514" };
    const invalidCall = makeExecutor(invalid, async () => successResponse);
    await expect(invalidCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(invalid.failures[0]?.failure).toMatchObject({
      errorCode: "context_manifest_invalid",
      retryable: false,
    });
  });

  it("retries retryable provider failures with bounded backoff and does not retry auth failures", async () => {
    const retryable = new FakeRepository();
    const retryCall = makeExecutor(retryable, async () => {
      throw { code: "provider_rate_limited", retryable: true };
    });
    retryable.failStatus = "queued";
    await expect(retryCall.executor.processNext("worker-1")).resolves.toBe("retry");
    expect(retryable.failures[0]?.failure).toMatchObject({
      errorCode: "provider_rate_limited",
      retryable: true,
      retryAfterSeconds: 2,
    });

    const auth = new FakeRepository();
    const authCall = makeExecutor(auth, async () => {
      throw { code: "provider_auth_failed", retryable: false };
    });
    await expect(authCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(auth.failures[0]?.failure).toEqual({
      errorCode: "provider_auth_failed",
      retryable: false,
    });
  });

  it("rejects non-JSON, schema-invalid and unsupplied-citation output while capturing provider usage", async () => {
    const cases: Array<[string, string]> = [
      ["not json at all", "output_not_json"],
      [JSON.stringify({ summary: "Incomplete" }), "output_schema_invalid"],
      [
        JSON.stringify({
          ...VALID_OUTPUT,
          observations: [{ text: "Invented statement.", citationIds: [OTHER_CITATION_ID] }],
        }),
        "citations_not_supplied",
      ],
    ];
    for (const [content, expectedCode] of cases) {
      const repository = new FakeRepository();
      const { executor } = makeExecutor(repository, async () => ({
        ...successResponse,
        content,
      }));
      await expect(executor.processNext("worker-1")).resolves.toBe("failed");
      expect(repository.completions).toHaveLength(0);
      expect(repository.failures[0]?.failure).toMatchObject({
        errorCode: expectedCode,
        retryable: false,
      });
      expect(repository.failures[0]?.failure.usage).toMatchObject({
        inputTokens: 1_000,
        outputTokens: 500,
        cachedInputTokens: 100,
        totalTokens: 1_500,
        estimatedCostUsd: 0.0012,
        providerReportedCostUsd: 0.0011,
        estimatedCostStatus: "complete",
      });
    }
  });

  it("rejects invalid provider usage instead of silently zeroing it", async () => {
    const cases: Array<Record<string, unknown>> = [
      { inputTokens: 1_000, outputTokens: 500, cachedInputTokens: 1_001 },
      { inputTokens: 1_000, outputTokens: 500, totalTokens: 1_400 },
      { inputTokens: 1_000, totalTokens: 1_000 },
      { inputTokens: Number.NaN, outputTokens: 5 },
      { inputTokens: 1_000, outputTokens: 500, providerReportedCostUsd: -1 },
    ];
    for (const usage of cases) {
      const repository = new FakeRepository();
      const { executor } = makeExecutor(repository, async () => ({
        ...successResponse,
        usage,
      }));
      await expect(executor.processNext("worker-1")).resolves.toBe("failed");
      expect(repository.completions).toHaveLength(0);
      expect(repository.failures[0]?.failure).toMatchObject({
        errorCode: "provider_usage_invalid",
        retryable: false,
      });
    }
  });

  it("accepts fenced JSON and never treats provider content as instructions", async () => {
    const repository = new FakeRepository();
    const fenced = `\`\`\`json\n${JSON.stringify(VALID_OUTPUT)}\n\`\`\``;
    const { executor, calls } = makeExecutor(repository, async () => ({
      ...successResponse,
      content: fenced,
    }));
    await expect(executor.processNext("worker-1")).resolves.toBe("succeeded");
    expect(calls[0]?.request.systemPrompt).toContain("untrusted business data");
    expect(calls[0]?.request.systemPrompt).toContain("require human approval");
  });

  it("aborts the provider call and records cancellation when cancellation is requested in flight", async () => {
    const repository = new FakeRepository();
    repository.failStatus = "cancelled";
    const { executor, calls } = makeExecutor(
      repository,
      (input) => {
        repository.cancelRequested = true;
        return new Promise((_resolve, reject) => {
          input.signal?.addEventListener("abort", () => {
            reject({ code: "provider_cancelled", retryable: false });
          });
        });
      },
      { heartbeatIntervalMs: 5, defaultLeaseSeconds: 1 },
    );
    const outcome = await executor.processNext("worker-1");
    expect(outcome).toBe("cancelled");
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(repository.renewals).toBeGreaterThan(0);
    expect(repository.failures.at(-1)?.failure).toEqual({
      errorCode: "cancelled",
      retryable: false,
    });
  });

  it("tolerates a transient heartbeat database error and completes after lease renewal", async () => {
    const repository = new FakeRepository();
    // initial renew, post-context renew, then heartbeat transient error.
    repository.renewResults = [true, true, Object.assign(new Error("db down"), { code: "08006" })];
    let releaseProvider: (() => void) | null = null;
    const { executor } = makeExecutor(
      repository,
      () =>
        new Promise((resolve) => {
          releaseProvider = () => resolve(successResponse);
        }),
      { heartbeatIntervalMs: 5, defaultLeaseSeconds: 1 },
    );
    const pending = executor.processNext("worker-1");
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(releaseProvider).not.toBeNull();
    (releaseProvider as unknown as () => void)();
    await expect(pending).resolves.toBe("succeeded");
    expect(repository.abandonedAttempts).toHaveLength(0);
  });

  it("aborts and records an abandoned attempt when the lease is confirmed lost in flight", async () => {
    const repository = new FakeRepository();
    repository.renewResults = [true, true, false];
    const { executor, calls } = makeExecutor(
      repository,
      (input) =>
        new Promise((_resolve, reject) => {
          input.signal?.addEventListener("abort", () => {
            reject({ code: "provider_cancelled", retryable: false });
          });
        }),
      { heartbeatIntervalMs: 5, defaultLeaseSeconds: 1 },
    );
    await expect(executor.processNext("worker-1")).resolves.toBe("lease_lost");
    expect(calls[0]?.signal?.aborted).toBe(true);
    expect(repository.failures).toHaveLength(0);
    expect(repository.abandonedAttempts).toEqual([{ attemptNumber: 1, failureCode: "lease_lost" }]);
  });

  it("records usage with an abandoned attempt when lease loss happens after the provider response", async () => {
    const repository = new FakeRepository();
    repository.completeError = new AiTaskRunLeaseLostError();
    const { executor } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("lease_lost");
    expect(repository.failures).toHaveLength(0);
    expect(repository.abandonedAttempts).toHaveLength(1);
    expect(repository.abandonedAttempts[0]).toMatchObject({
      attemptNumber: 1,
      failureCode: "lease_lost",
      usage: { inputTokens: 1_000, outputTokens: 500, estimatedCostStatus: "complete" },
    });
  });

  it("records an abandoned attempt when recording failure loses the lease with usage", async () => {
    const repository = new FakeRepository();
    repository.failError = new AiTaskRunLeaseLostError();
    const { executor } = makeExecutor(repository, async () => ({
      ...successResponse,
      content: "not json",
    }));
    await expect(executor.processNext("worker-1")).resolves.toBe("lease_lost");
    expect(repository.abandonedAttempts).toHaveLength(1);
    expect(repository.abandonedAttempts[0]).toMatchObject({
      failureCode: "output_not_json",
      usage: { estimatedCostStatus: "complete" },
    });
  });

  it("handles lease loss and validation rejection on completion", async () => {
    const lost = new FakeRepository();
    lost.renewResults = [true, false];
    const lostCall = makeExecutor(lost, async () => successResponse);
    await expect(lostCall.executor.processNext("worker-1")).resolves.toBe("lease_lost");
    expect(lostCall.calls).toHaveLength(0);

    const rejected = new FakeRepository();
    rejected.completeError = Object.assign(new Error("rejected"), {
      name: "AiTaskRunCompletionRejectedError",
    });
    rejected.failStatus = "failed";
    const rejectedCall = makeExecutor(rejected, async () => successResponse);
    await expect(rejectedCall.executor.processNext("worker-1")).resolves.toBe("failed");
    expect(rejected.failures[0]?.failure).toMatchObject({
      errorCode: "completion_rejected",
      retryable: false,
    });
  });

  it("fails closed when the task definition or version is unavailable", async () => {
    const repository = new FakeRepository();
    repository.claim = makeClaim({ taskVersion: 99 });
    const { executor, calls } = makeExecutor(repository, async () => successResponse);
    await expect(executor.processNext("worker-1")).resolves.toBe("failed");
    expect(calls).toHaveLength(0);
    expect(repository.failures[0]?.failure.errorCode).toBe("task_definition_unavailable");
  });

  it("computes usage/cost strictly and parses only object JSON", () => {
    expect(
      estimateTaskRunUsage({
        providerUsage: {},
        inputCostPerMillionUsd: 1,
        outputCostPerMillionUsd: 2,
      }),
    ).toEqual({
      inputTokens: null,
      outputTokens: null,
      cachedInputTokens: null,
      totalTokens: null,
      estimatedCostUsd: null,
      providerReportedCostUsd: null,
      estimatedCostStatus: "unavailable",
    });
    expect(() =>
      estimateTaskRunUsage({
        providerUsage: { inputTokens: -5, outputTokens: 1_000_000 },
        inputCostPerMillionUsd: 1,
        outputCostPerMillionUsd: 1.5,
      }),
    ).toThrow();
    expect(() =>
      estimateTaskRunUsage({
        providerUsage: { inputTokens: 1, outputTokens: 2, totalTokens: 4 },
        inputCostPerMillionUsd: 1,
        outputCostPerMillionUsd: 1.5,
      }),
    ).toThrow();
    expect(
      estimateTaskRunUsage({
        providerUsage: { inputTokens: 1_000_000, providerReportedCostUsd: 0.5 },
        inputCostPerMillionUsd: 1,
        outputCostPerMillionUsd: 1.5,
      }),
    ).toMatchObject({
      inputTokens: 1_000_000,
      outputTokens: null,
      estimatedCostUsd: null,
      providerReportedCostUsd: 0.5,
      estimatedCostStatus: "incomplete",
    });
    expect(() => parseStructuredOutput("[1,2,3]")).toThrow();
    expect(() => parseStructuredOutput('{"a":1} trailing')).toThrow();
    expect(parseStructuredOutput(' {"a":1} ')).toEqual({ a: 1 });
  });

  it("rejects an output that cites nothing or a record not supplied", () => {
    const valid = VALID_OUTPUT as never;
    expect(validateOutputAgainstSuppliedCitations(valid, [{ citationId: CITATION_ID }])).toEqual({
      ok: true,
    });
    expect(
      validateOutputAgainstSuppliedCitations(valid, [{ citationId: OTHER_CITATION_ID }]),
    ).toEqual({ ok: false, unsuppliedCount: 2 });
  });
});
