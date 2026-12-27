import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { structuredLog } from "../observability/structured-log";
import { AiTaskWorkerDatabasePool } from "../database/ai-task-worker-database-pool";

export interface AiScheduleRunSummary {
  attempted: number;
  queued: number;
  denied: number;
  budgetBlocked: number;
  failed: number;
}

function pollIntervalMs(): number {
  const configured = Number(process.env.AI_SCHEDULE_RUNNER_POLL_MS ?? 60_000);
  if (!Number.isFinite(configured)) return 60_000;
  return Math.min(3_600_000, Math.max(10_000, Math.trunc(configured)));
}

function batchLimit(): number {
  const configured = Number(process.env.AI_SCHEDULE_RUNNER_BATCH ?? 10);
  if (!Number.isFinite(configured)) return 10;
  return Math.min(50, Math.max(1, Math.trunc(configured)));
}

/**
 * Optional recurring-analysis scheduler. It only queues durable task runs
 * through the worker-only enqueue RPC and never calls a provider itself.
 * Disabled by default and deliberately requires BOTH AI_TASK_WORKER_ENABLED
 * and AI_SCHEDULE_RUNNER_ENABLED to be explicitly true, so activating one gate
 * never starts recurring processing by accident.
 */
@Injectable()
export class AiScheduleRunnerService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(private readonly workerDatabase: AiTaskWorkerDatabasePool) {}

  onModuleInit(): void {
    if (
      process.env.AI_TASK_WORKER_ENABLED !== "true" ||
      process.env.AI_SCHEDULE_RUNNER_ENABLED !== "true"
    ) {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, pollIntervalMs());
    void this.tick();
    structuredLog("info", "ai_schedule_runner.started", { poll_ms: pollIntervalMs() });
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<AiScheduleRunSummary | null> {
    if (this.ticking) return null;
    this.ticking = true;
    try {
      const summary = await this.runOnce();
      if (summary.attempted > 0) {
        structuredLog("info", "ai_schedule_runner.tick", { ...summary });
      }
      return summary;
    } catch {
      structuredLog("error", "ai_schedule_runner.tick_failed", {});
      return null;
    } finally {
      this.ticking = false;
    }
  }

  async runOnce(limit = batchLimit()): Promise<AiScheduleRunSummary> {
    const connection = await this.workerDatabase.acquire();
    let destroy = false;
    try {
      await connection.client.query("BEGIN");
      await connection.client.query("SET LOCAL ROLE bomi_ai_task_worker");
      const result = await connection.client.query<{ outcome: string | null }>(
        `SELECT outcome FROM bomi.enqueue_due_ai_analysis_schedules($1::int)`,
        [limit],
      );
      await connection.client.query("COMMIT");
      const summary: AiScheduleRunSummary = {
        attempted: result.rows.length,
        queued: 0,
        denied: 0,
        budgetBlocked: 0,
        failed: 0,
      };
      for (const row of result.rows) {
        if (row.outcome === "queued") summary.queued += 1;
        else if (row.outcome === "denied") summary.denied += 1;
        else if (row.outcome === "budget_blocked") summary.budgetBlocked += 1;
        else summary.failed += 1;
      }
      return summary;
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
