import { ApiException, DatabaseNotConfiguredError } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { AiTaskWorkerDatabasePool } from "../../../infrastructure/database/ai-task-worker-database-pool";
import { encryptAiCredential } from "../infrastructure/ai-credential-crypto";
import { AiProviderGateway, AiProviderGatewayError } from "./provider-gateway";
import {
  createAnalysisSchedule,
  createFindingWorkflowTask,
  createUsageBudget,
  listUsageBudgets,
  readUsageSummary,
  recordProviderConnectionTest,
  runAnalysisSchedule,
  runSyntheticProviderProbe,
  safeProviderTestErrorCode,
  setDefaultModel,
  updateAnalysisScheduleStatus,
  updateUsageBudget,
} from "./platform-governance";

const KEY = "cd".repeat(32);
const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const CONNECTION_ID = "33333333-3333-4333-8333-333333333333";
const MODEL_ID = "44444444-4444-4444-8444-444444444444";
const SCOPE_ID = "55555555-5555-4555-8555-555555555555";
const RUN_ID = "66666666-6666-4666-8666-666666666666";
const BUDGET_ID = "77777777-7777-4777-8777-777777777777";
const SCHEDULE_ID = "88888888-8888-4888-8888-888888888888";
const SECRET = "sk-or-synthetic-secret-value-1234567890";

interface Call {
  sql: string;
  params: readonly unknown[];
}

function fakeClient(
  respond: (
    sql: string,
    params: readonly unknown[],
  ) => Record<string, unknown>[] | undefined = () => undefined,
  error?: unknown,
) {
  const calls: Call[] = [];
  const client: SessionQueryClient = {
    async query<Row extends Record<string, unknown>>(sql: string, params: readonly unknown[] = []) {
      calls.push({ sql, params });
      if (error) throw error;
      return { rows: (respond(sql, params) ?? []) as Row[] };
    },
  };
  return { client, calls };
}

function pgError(code: string): Error & { code: string } {
  return Object.assign(new Error("database error"), { code });
}

describe("AI platform governance service", () => {
  const original = { ...process.env };

  beforeEach(() => {
    process.env.AI_CREDENTIAL_KEY = KEY;
    delete process.env.AI_CREDENTIAL_KEYS;
    delete process.env.AI_CREDENTIAL_KEY_VERSION;
  });

  afterEach(() => {
    process.env = { ...original };
  });

  describe("synthetic provider probe boundary", () => {
    function encryptedCredential() {
      return encryptAiCredential(SECRET, { tenantId: TENANT_ID, connectionId: CONNECTION_ID });
    }

    function fakeWorkerPool(
      overrides: {
        target?: Record<string, unknown>;
        events?: string[];
        beginError?: unknown;
      } = {},
    ) {
      const events = overrides.events ?? [];
      let released = false;
      let destroyArg = false;
      const target =
        overrides.target ??
        (() => {
          const credential = encryptedCredential();
          return {
            tenant_id: TENANT_ID,
            connection_id: CONNECTION_ID,
            provider_key: "openrouter",
            ownership: "business_owned",
            endpoint_url: "https://openrouter.ai/api/v1",
            model_allowlist: ["openai/gpt-4.1-mini"],
            network_settings: {},
            model_id: MODEL_ID,
            model_key: "openai/gpt-4.1-mini",
            max_output_tokens: 128,
            credential: {
              ciphertext: credential.ciphertext,
              iv: credential.iv,
              tag: credential.tag,
              key_version: credential.keyVersion,
              fingerprint: credential.fingerprint,
            },
          };
        })();
      const pool = {
        acquire: async () => {
          if (overrides.beginError) throw overrides.beginError;
          return {
            client: {
              async query(sql: string, params: readonly unknown[] = []) {
                events.push(sql.trim().split(/\s+/)[0]?.toUpperCase() ?? "SQL");
                if (sql.includes("read_ai_connection_test_target")) {
                  expect(params).toEqual([CONNECTION_ID, MODEL_ID]);
                  return { rows: [{ target }], rowCount: 1 };
                }
                return { rows: [], rowCount: 0 };
              },
            },
            release(destroy = false) {
              released = true;
              destroyArg = destroy;
            },
          };
        },
      } as unknown as AiTaskWorkerDatabasePool;
      return {
        pool,
        events,
        get released() {
          return released;
        },
        get destroyArg() {
          return destroyArg;
        },
      };
    }

    it("reads the test target before outbound I/O, ends the worker transaction, and never returns or logs the secret", async () => {
      const worker = fakeWorkerPool();
      let seenInput: Parameters<AiProviderGateway["complete"]>[0] | undefined;
      const gateway = {
        async complete(input: Parameters<AiProviderGateway["complete"]>[0]) {
          worker.events.push("GATEWAY");
          seenInput = input;
          return {
            content: '{"ok":true}',
            usage: {
              inputTokens: 1,
              outputTokens: 1,
              totalTokens: 2,
              cachedInputTokens: 0,
              providerReportedCostUsd: 0,
            },
          };
        },
      } as unknown as AiProviderGateway;

      const outcome = await runSyntheticProviderProbe(worker.pool, gateway, {
        tenantId: TENANT_ID,
        userAccountId: USER_ID,
        connectionId: CONNECTION_ID,
        modelId: MODEL_ID,
      });

      expect(outcome.status).toBe("succeeded");
      expect(outcome.errorCode).toBeNull();
      expect(outcome.latencyMs).toBeGreaterThanOrEqual(0);
      expect(worker.events.indexOf("COMMIT")).toBeGreaterThan(-1);
      expect(worker.events.indexOf("COMMIT")).toBeLessThan(worker.events.indexOf("GATEWAY"));
      expect(worker.released).toBe(true);
      expect(worker.destroyArg).toBe(false);
      expect(seenInput?.apiKey).toBe(SECRET);
      expect(seenInput?.connection).toMatchObject({
        id: CONNECTION_ID,
        providerKey: "openrouter",
        ownership: "business_owned",
      });
      expect(seenInput?.request.systemPrompt).toContain("synthetic");
      expect(seenInput?.request.userPrompt).toContain("No business data is included");
      expect(seenInput?.request.maxOutputTokens).toBeLessThanOrEqual(128);
      expect(seenInput?.request.jsonObjectOutput).toBe(false);
      expect(seenInput?.request.disableReasoning).toBe(true);
      expect(JSON.stringify(outcome)).not.toContain(SECRET);
    });

    it("maps provider failures to safe error codes without returning provider content", async () => {
      const worker = fakeWorkerPool({
        target: (() => {
          const credential = encryptedCredential();
          return {
            tenant_id: TENANT_ID,
            connection_id: CONNECTION_ID,
            provider_key: "openrouter",
            ownership: "business_owned",
            endpoint_url: "https://openrouter.ai/api/v1",
            model_allowlist: ["openai/gpt-4.1-mini"],
            network_settings: {},
            model_id: MODEL_ID,
            model_key: "openai/gpt-4.1-mini",
            max_output_tokens: 64,
            credential: {
              ciphertext: credential.ciphertext,
              iv: credential.iv,
              tag: credential.tag,
              key_version: credential.keyVersion,
              fingerprint: credential.fingerprint,
            },
          };
        })(),
      });
      const gateway = {
        async complete() {
          throw new AiProviderGatewayError("provider_auth_failed", false, 401);
        },
      } as unknown as AiProviderGateway;
      const outcome = await runSyntheticProviderProbe(worker.pool, gateway, {
        tenantId: TENANT_ID,
        userAccountId: USER_ID,
        connectionId: CONNECTION_ID,
        modelId: MODEL_ID,
      });
      expect(outcome.status).toBe("failed");
      expect(outcome.errorCode).toBe("provider_auth_failed");
      expect(JSON.stringify(outcome)).not.toContain(SECRET);
    });

    it("maps unknown provider failures to provider_test_failed", () => {
      expect(safeProviderTestErrorCode(new AiProviderGatewayError("raw_secret_error", false))).toBe(
        "provider_test_failed",
      );
      expect(safeProviderTestErrorCode(new Error("network stack detail"))).toBe(
        "provider_test_failed",
      );
    });

    it("rejects a target whose ownership or tenant does not match and never calls the provider", async () => {
      const credential = encryptedCredential();
      const baseTarget = {
        tenant_id: TENANT_ID,
        connection_id: CONNECTION_ID,
        provider_key: "openrouter",
        ownership: "business_owned",
        endpoint_url: "https://openrouter.ai/api/v1",
        model_allowlist: ["openai/gpt-4.1-mini"],
        network_settings: {},
        model_id: MODEL_ID,
        model_key: "openai/gpt-4.1-mini",
        max_output_tokens: 64,
        credential: {
          ciphertext: credential.ciphertext,
          iv: credential.iv,
          tag: credential.tag,
          key_version: credential.keyVersion,
          fingerprint: credential.fingerprint,
        },
      };
      let called = 0;
      const gateway = {
        async complete() {
          called += 1;
          throw new Error("should not be called");
        },
      } as unknown as AiProviderGateway;

      const platform = fakeWorkerPool({
        target: { ...baseTarget, ownership: "platform_managed" },
      });
      await expect(
        runSyntheticProviderProbe(platform.pool, gateway, {
          tenantId: TENANT_ID,
          userAccountId: USER_ID,
          connectionId: CONNECTION_ID,
          modelId: MODEL_ID,
        }),
      ).rejects.toMatchObject({ status: 403, code: "permission_denied" });

      const wrongTenant = fakeWorkerPool({
        target: { ...baseTarget, tenant_id: "99999999-9999-4999-8999-999999999999" },
      });
      await expect(
        runSyntheticProviderProbe(wrongTenant.pool, gateway, {
          tenantId: TENANT_ID,
          userAccountId: USER_ID,
          connectionId: CONNECTION_ID,
          modelId: MODEL_ID,
        }),
      ).rejects.toMatchObject({ status: 503, code: "ai_provider_test_unavailable" });
      expect(called).toBe(0);
      expect(platform.destroyArg).toBe(true);
      expect(wrongTenant.destroyArg).toBe(true);
    });

    it("maps a missing worker pool configuration to 503 and a worker permission error to 403", async () => {
      const gateway = new AiProviderGateway();
      const missing = {
        acquire: async () => {
          throw new DatabaseNotConfiguredError();
        },
      } as unknown as AiTaskWorkerDatabasePool;
      await expect(
        runSyntheticProviderProbe(missing, gateway, {
          tenantId: TENANT_ID,
          userAccountId: USER_ID,
          connectionId: CONNECTION_ID,
          modelId: MODEL_ID,
        }),
      ).rejects.toMatchObject({ status: 503, code: "ai_governance_unavailable" });

      const denied = {
        acquire: async () => ({
          client: {
            async query(sql: string) {
              if (sql.includes("read_ai_connection_test_target")) throw pgError("42501");
              return { rows: [], rowCount: 0 };
            },
          },
          release() {},
        }),
      } as unknown as AiTaskWorkerDatabasePool;
      await expect(
        runSyntheticProviderProbe(denied, gateway, {
          tenantId: TENANT_ID,
          userAccountId: USER_ID,
          connectionId: CONNECTION_ID,
          modelId: MODEL_ID,
        }),
      ).rejects.toMatchObject({ status: 403, code: "permission_denied" });
    });
  });

  describe("governance RPC mappings", () => {
    it("records a provider test and maps permission, validation and conflict errors", async () => {
      const ok = fakeClient((sql) =>
        sql.includes("record_ai_provider_connection_test") ? [{ id: "test-1" }] : [],
      );
      await expect(
        recordProviderConnectionTest(
          ok.client,
          CONNECTION_ID,
          { modelId: MODEL_ID },
          {
            status: "succeeded",
            latencyMs: 90,
            errorCode: null,
          },
        ),
      ).resolves.toEqual({
        ok: true,
        id: "test-1",
        status: "succeeded",
        latencyMs: 90,
        errorCode: null,
      });

      const denied = fakeClient(undefined, pgError("42501"));
      await expect(
        recordProviderConnectionTest(
          denied.client,
          CONNECTION_ID,
          { modelId: MODEL_ID },
          {
            status: "failed",
            latencyMs: 0,
            errorCode: "provider_test_failed",
          },
        ),
      ).rejects.toMatchObject({ status: 403, code: "permission_denied" });

      const invalid = fakeClient(undefined, pgError("23514"));
      await expect(
        recordProviderConnectionTest(
          invalid.client,
          CONNECTION_ID,
          { modelId: MODEL_ID },
          {
            status: "failed",
            latencyMs: 0,
            errorCode: "provider_test_failed",
          },
        ),
      ).rejects.toMatchObject({ status: 400, code: "ai_configuration_invalid" });
    });

    it("sets and validates default models, budgets and schedules", async () => {
      const defaultOk = fakeClient();
      await expect(setDefaultModel(defaultOk.client, { modelId: MODEL_ID })).resolves.toEqual({
        ok: true,
      });
      expect(defaultOk.calls[0]?.sql).toContain("set_ai_default_model");

      const budgetOk = fakeClient((sql) =>
        sql.includes("create_ai_usage_budget") ? [{ id: BUDGET_ID }] : [],
      );
      await expect(
        createUsageBudget(budgetOk.client, {
          name: "Monthly limit",
          scopeType: "business",
          scopeId: SCOPE_ID,
          monthlyLimitUsd: 25,
          warningThresholdPercent: 80,
          enforcementMode: "monitor",
        }),
      ).resolves.toEqual({ ok: true, id: BUDGET_ID });
      const budgetParams = budgetOk.calls[0]?.params ?? [];
      expect(budgetParams.slice(1)).toEqual([
        "Monthly limit",
        "business",
        SCOPE_ID,
        25,
        80,
        "monitor",
      ]);

      const budgetConflict = fakeClient(undefined, pgError("23505"));
      await expect(
        createUsageBudget(budgetConflict.client, {
          name: "Monthly limit",
          scopeType: "business",
          scopeId: SCOPE_ID,
          monthlyLimitUsd: 25,
          warningThresholdPercent: 80,
          enforcementMode: "monitor",
        }),
      ).rejects.toMatchObject({ status: 409, code: "ai_budget_exists" });

      const budgetUpdated = fakeClient();
      await expect(
        updateUsageBudget(budgetUpdated.client, BUDGET_ID, {
          status: "active",
          monthlyLimitUsd: 40,
          warningThresholdPercent: 70,
          enforcementMode: "block_new_runs",
        }),
      ).resolves.toEqual({ ok: true });
      expect(budgetUpdated.calls[0]?.params).toEqual([
        BUDGET_ID,
        "active",
        40,
        70,
        "block_new_runs",
      ]);

      const scheduleOk = fakeClient((sql) =>
        sql.includes("create_ai_analysis_schedule") ? [{ id: SCHEDULE_ID }] : [],
      );
      await expect(
        createAnalysisSchedule(scheduleOk.client, {
          name: "Weekly finance review",
          taskKey: "finance",
          modelId: MODEL_ID,
          scopeType: "business",
          scopeId: SCOPE_ID,
          parameters: { periodDays: 30, maxRecords: 25 },
          cadence: "weekly",
        }),
      ).resolves.toEqual({ ok: true, id: SCHEDULE_ID });
      expect(String(scheduleOk.calls[0]?.params[6])).toBe(
        JSON.stringify({ periodDays: 30, maxRecords: 25 }),
      );
      expect(scheduleOk.calls[0]?.params[8]).toBeNull();

      const scheduleStatus = fakeClient();
      await expect(
        updateAnalysisScheduleStatus(scheduleStatus.client, SCHEDULE_ID, { status: "paused" }),
      ).resolves.toEqual({ ok: true });

      const scheduleRun = fakeClient((sql) =>
        sql.includes("run_ai_analysis_schedule") ? [{ run_id: RUN_ID }] : [],
      );
      await expect(runAnalysisSchedule(scheduleRun.client, SCHEDULE_ID, {})).resolves.toEqual({
        ok: true,
        taskRunId: RUN_ID,
      });

      const slotConflict = fakeClient(undefined, pgError("23505"));
      await expect(runAnalysisSchedule(slotConflict.client, SCHEDULE_ID, {})).rejects.toMatchObject(
        { status: 409, code: "ai_schedule_slot_already_queued" },
      );
    });

    it("creates a finding workflow task only from the returned link record and maps conflicts", async () => {
      const ok = fakeClient((sql) =>
        sql.includes("create_ai_finding_workflow_task")
          ? [{ link: { workflow_task_id: "task-1", link_id: "link-1" } }]
          : [],
      );
      await expect(
        createFindingWorkflowTask(ok.client, RUN_ID, { findingIndex: 0 }),
      ).resolves.toEqual({ ok: true, workflowTaskId: "task-1", linkId: "link-1" });
      expect(ok.calls[0]?.params).toEqual([RUN_ID, 0, null]);

      const duplicate = fakeClient(undefined, pgError("23505"));
      await expect(
        createFindingWorkflowTask(duplicate.client, RUN_ID, { findingIndex: 0 }),
      ).rejects.toMatchObject({ status: 409, code: "ai_finding_already_submitted" });

      const notReady = fakeClient(undefined, pgError("23514"));
      await expect(
        createFindingWorkflowTask(notReady.client, RUN_ID, { findingIndex: 0 }),
      ).rejects.toMatchObject({ status: 400, code: "ai_finding_not_ready" });

      const emptyLink = fakeClient((sql) =>
        sql.includes("create_ai_finding_workflow_task") ? [{ link: {} }] : [],
      );
      await expect(
        createFindingWorkflowTask(emptyLink.client, RUN_ID, { findingIndex: 0 }),
      ).rejects.toMatchObject({ status: 403, code: "permission_denied" });
    });

    it("maps usage summary rows and budget progress with safe zero-limit handling", async () => {
      const usage = fakeClient((sql) =>
        sql.includes("read_ai_usage_summary")
          ? [
              {
                task_key: "finance",
                scope_type: "business",
                scope_id: SCOPE_ID,
                model_id: MODEL_ID,
                model_display_name: "Qwen",
                model_key: "qwen",
                provider_key: "openrouter",
                connection_name: "Primary",
                provider_attempts: 2,
                input_tokens: 100,
                output_tokens: 40,
                cached_input_tokens: 5,
                total_tokens: 140,
                estimated_cost_usd: 0.0002,
                provider_reported_cost_usd: 0.0003,
              },
            ]
          : [],
      );
      await expect(
        readUsageSummary(usage.client, { scopeType: "business", scopeId: SCOPE_ID }),
      ).resolves.toEqual([
        {
          taskKey: "finance",
          scopeType: "business",
          scopeId: SCOPE_ID,
          modelId: MODEL_ID,
          modelDisplayName: "Qwen",
          modelKey: "qwen",
          providerKey: "openrouter",
          connectionName: "Primary",
          providerAttempts: 2,
          inputTokens: 100,
          outputTokens: 40,
          cachedInputTokens: 5,
          totalTokens: 140,
          estimatedCostUsd: 0.0002,
          providerReportedCostUsd: 0.0003,
        },
      ]);

      const budgets = fakeClient((sql) =>
        sql.includes("list_ai_usage_budget_progress")
          ? [
              {
                id: BUDGET_ID,
                name: "Limit",
                scope_type: "business",
                scope_id: SCOPE_ID,
                monthly_limit_usd: "20",
                warning_threshold_percent: 80,
                enforcement_mode: "block_new_runs",
                status: "active",
                owner_user_account_id: USER_ID,
                month_spent_usd: "5",
                month_run_count: 3,
                created_at: "2026-12-01T00:00:00Z",
                updated_at: "2026-12-02T00:00:00Z",
              },
              {
                id: "other",
                name: "Zero",
                scope_type: "business",
                scope_id: SCOPE_ID,
                monthly_limit_usd: 0,
                warning_threshold_percent: 80,
                enforcement_mode: "monitor",
                status: "active",
                owner_user_account_id: USER_ID,
                month_spent_usd: 0,
                month_run_count: 0,
                created_at: "2026-12-01T00:00:00Z",
                updated_at: "2026-12-02T00:00:00Z",
              },
            ]
          : [],
      );
      const rows = await listUsageBudgets(budgets.client, {
        scopeType: "business",
        scopeId: SCOPE_ID,
      });
      expect(rows[0]).toMatchObject({
        id: BUDGET_ID,
        monthlyLimitUsd: 20,
        monthSpentUsd: 5,
        monthPercentUsed: 25,
        enforcementMode: "block_new_runs",
      });
      expect(rows[1]).toMatchObject({ id: "other", monthPercentUsed: 0 });
    });

    it("maps budget-reached and availability errors to 409 and 503", async () => {
      const budgetBlocked = fakeClient(undefined, pgError("P0B01"));
      await expect(
        createUsageBudget(budgetBlocked.client, {
          name: "Limit",
          scopeType: "business",
          scopeId: SCOPE_ID,
          monthlyLimitUsd: 1,
          warningThresholdPercent: 80,
          enforcementMode: "block_new_runs",
        }),
      ).rejects.toMatchObject({ status: 409, code: "ai_usage_budget_reached" });

      const missing = fakeClient(undefined, new DatabaseNotConfiguredError());
      await expect(listUsageBudgets(missing.client, {})).rejects.toBeInstanceOf(
        DatabaseNotConfiguredError,
      );
      await expect(
        createUsageBudget(missing.client, {
          name: "Limit",
          scopeType: "business",
          scopeId: SCOPE_ID,
          monthlyLimitUsd: 1,
          warningThresholdPercent: 80,
          enforcementMode: "monitor",
        }),
      ).rejects.toMatchObject({ status: 503, code: "ai_governance_unavailable" });

      const unknown = fakeClient(undefined, new Error("unexpected"));
      await expect(setDefaultModel(unknown.client, { modelId: MODEL_ID })).rejects.toBeInstanceOf(
        Error,
      );
    });
  });

  describe("validation contracts", () => {
    it("applies safe defaults and rejects invalid governance inputs", async () => {
      const validation = await import("@bomi/validation");
      const budget = validation.aiUsageBudgetCreateSchema.parse({
        name: " Limit ",
        scopeType: "business",
        scopeId: SCOPE_ID,
        monthlyLimitUsd: 10,
      });
      expect(budget).toMatchObject({
        name: "Limit",
        warningThresholdPercent: 80,
        enforcementMode: "monitor",
      });
      expect(() =>
        validation.aiUsageBudgetCreateSchema.parse({
          name: "Limit",
          scopeType: "business",
          scopeId: SCOPE_ID,
          monthlyLimitUsd: -1,
        }),
      ).toThrow();
      expect(() =>
        validation.aiAnalysisScheduleCreateSchema.parse({
          name: "Bad",
          taskKey: "unknown",
          modelId: MODEL_ID,
          scopeType: "business",
          scopeId: SCOPE_ID,
          cadence: "daily",
        }),
      ).toThrow();
      expect(() => validation.aiFindingWorkflowCreateSchema.parse({ findingIndex: -1 })).toThrow();
    });
  });
});
