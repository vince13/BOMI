import type { AiTaskWorkerDatabasePool } from "../database/ai-task-worker-database-pool";
import { AiScheduleRunnerService } from "./ai-schedule-runner.service";

function fakePool(outcomes: Array<string | null>) {
  const queries: string[] = [];
  let released = false;
  const pool = {
    acquire: async () => ({
      client: {
        async query(sql: string) {
          queries.push(sql);
          if (sql.includes("enqueue_due_ai_analysis_schedules")) {
            return {
              rows: outcomes.map((outcome) => ({ outcome, schedule_id: "s", task_run_id: "r" })),
              rowCount: outcomes.length,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      },
      release() {
        released = true;
      },
    }),
  } as unknown as AiTaskWorkerDatabasePool;
  return {
    pool,
    queries,
    get released() {
      return released;
    },
  };
}

describe("AI schedule runner", () => {
  it("queues due schedules through the worker role inside a bounded transaction", async () => {
    const fake = fakePool(["queued", "budget_blocked", "denied", "duplicate_slot", "failed"]);
    const runner = new AiScheduleRunnerService(fake.pool);
    const summary = await runner.runOnce(5);
    expect(summary).toEqual({
      attempted: 5,
      queued: 1,
      denied: 1,
      budgetBlocked: 1,
      failed: 2,
    });
    expect(fake.queries[0]).toBe("BEGIN");
    expect(fake.queries[1]).toBe("SET LOCAL ROLE bomi_ai_task_worker");
    expect(fake.queries[2]).toContain("bomi.enqueue_due_ai_analysis_schedules");
    expect(fake.queries[3]).toBe("COMMIT");
    expect(fake.released).toBe(true);
  });

  it("rolls back and rethrows on an RPC error", async () => {
    const queries: string[] = [];
    const pool = {
      acquire: async () => ({
        client: {
          async query(sql: string) {
            queries.push(sql);
            if (sql.includes("enqueue_due_ai_analysis_schedules")) throw new Error("boom");
            return { rows: [], rowCount: 0 };
          },
        },
        release() {},
      }),
    } as unknown as AiTaskWorkerDatabasePool;
    const runner = new AiScheduleRunnerService(pool);
    await expect(runner.runOnce()).rejects.toThrow("boom");
    expect(queries).toContain("ROLLBACK");
  });

  it("stays disabled unless both worker and scheduler gates are explicitly true", () => {
    const original = { ...process.env };
    try {
      delete process.env.AI_TASK_WORKER_ENABLED;
      delete process.env.AI_SCHEDULE_RUNNER_ENABLED;
      const fake = fakePool([]);
      const runner = new AiScheduleRunnerService(fake.pool);
      runner.onModuleInit();
      expect((runner as unknown as { timer: unknown }).timer).toBeNull();
      process.env.AI_TASK_WORKER_ENABLED = "true";
      runner.onModuleInit();
      expect((runner as unknown as { timer: unknown }).timer).toBeNull();
      runner.onModuleDestroy();
      expect((runner as unknown as { timer: unknown }).timer).toBeNull();
    } finally {
      process.env = { ...original };
    }
  });
});
