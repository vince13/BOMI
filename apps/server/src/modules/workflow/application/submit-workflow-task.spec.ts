import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordWorkflowDecision, submitWorkflowTask } from "./submit-workflow-task";

describe("workflow tasks", () => {
  it("submits the task from the session tenant and sends no actor", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: async (text: string) => {
        sql = text;
        return { rows: [] };
      },
    };
    await expect(
      submitWorkflowTask(client, {
        title: "Count the delivery",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
      }),
    ).resolves.toEqual({ ok: true });
    expect(sql).toContain("INSERT INTO workflow_tasks");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("submitted_by");
  });

  it("records a decision without sending an actor", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: async (text: string) => {
        sql = text;
        return { rows: [] };
      },
    };
    await expect(
      recordWorkflowDecision(client, {
        taskId: "e1111111-1111-4111-8111-111111111111",
        decision: "approved",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
      }),
    ).resolves.toEqual({ ok: true });
    expect(sql).toContain("INSERT INTO workflow_decisions");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("owner_user_account_id");
  });

  it("fails closed when the database rejects the task", async () => {
    const denied = Object.assign(new Error("workflow access is not granted"), { code: "42501" });
    const client: SessionQueryClient = {
      query: async () => {
        throw denied;
      },
    };
    await expect(
      submitWorkflowTask(client, {
        title: "Count the delivery",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
      }),
    ).resolves.toEqual({ ok: false, reason: "workflow_access_not_granted" });
  });
});
