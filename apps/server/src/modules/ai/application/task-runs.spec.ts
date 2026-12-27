import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { createTaskRun } from "./task-runs";

const SCOPE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MODEL_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function failingClient(code: string): SessionQueryClient {
  return {
    async query() {
      throw Object.assign(new Error("database error"), { code });
    },
  };
}

describe("AI task runs service", () => {
  const input = {
    taskKey: "inventory" as const,
    modelId: MODEL_ID,
    idempotencyKey: "task-run-budget-test",
    parameters: { periodDays: 30, maxRecords: 25 },
    scopeType: "business" as const,
    scopeId: SCOPE_ID,
  };

  it("maps an exact-node budget rejection to a 409 budget code", async () => {
    await expect(createTaskRun(failingClient("P0B01"), input)).rejects.toMatchObject({
      status: 409,
      code: "ai_usage_budget_reached",
    });
  });

  it("keeps idempotency and permission errors distinct", async () => {
    await expect(createTaskRun(failingClient("23505"), input)).rejects.toMatchObject({
      status: 409,
      code: "ai_idempotency_conflict",
    });
    await expect(createTaskRun(failingClient("42501"), input)).rejects.toMatchObject({
      status: 403,
      code: "permission_denied",
    });
    await expect(createTaskRun(failingClient("P0B01"), input)).rejects.toBeInstanceOf(ApiException);
  });
});
