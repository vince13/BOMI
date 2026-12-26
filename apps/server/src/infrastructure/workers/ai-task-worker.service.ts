import { hostname } from "node:os";
import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { structuredLog } from "../../infrastructure/observability/structured-log";
import { AiTaskWorkerDatabasePool } from "../../infrastructure/database/ai-task-worker-database-pool";
import { AiProviderGateway } from "../../modules/ai/application/provider-gateway";
import { findAiTaskDefinition } from "../../modules/ai/application/task-catalogue";
import {
  AiTaskRunExecutor,
  type AiTaskRunExecutionOutcome,
} from "../../modules/ai/application/task-run-executor";
import { PostgresAiTaskRunRepository } from "../../modules/ai/infrastructure/ai-task-run-repository";

function workerIdentifier(): string {
  const configured = process.env.AI_TASK_WORKER_ID?.trim() || "ai-worker";
  const raw = `${configured}:${hostname()}:${process.pid}`;
  return raw.replace(/[^A-Za-z0-9._:-]/g, "_").slice(0, 120);
}

function pollIntervalMs(): number {
  const configured = Number(process.env.AI_TASK_WORKER_POLL_MS ?? 2_000);
  if (!Number.isFinite(configured)) return 2_000;
  return Math.min(60_000, Math.max(500, Math.trunc(configured)));
}

function maxRunsPerTick(): number {
  const configured = Number(process.env.AI_TASK_WORKER_BATCH ?? 5);
  if (!Number.isFinite(configured)) return 5;
  return Math.min(25, Math.max(1, Math.trunc(configured)));
}

/**
 * Disabled by default. When AI_TASK_WORKER_ENABLED=true is explicitly set in a
 * reviewed deployment, polls the durable ai_task_runs table through the
 * PostgreSQL lease RPCs. No timer runs when the variable is absent.
 */
@Injectable()
export class AiTaskWorkerService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;
  private readonly executor: AiTaskRunExecutor;
  private readonly workerId = workerIdentifier();

  constructor(database: AiTaskWorkerDatabasePool) {
    const repository = new PostgresAiTaskRunRepository(database);
    this.executor = new AiTaskRunExecutor({
      repository,
      gateway: new AiProviderGateway(),
      findDefinition: findAiTaskDefinition,
    });
  }

  onModuleInit(): void {
    if (process.env.AI_TASK_WORKER_ENABLED !== "true") return;
    this.timer = setInterval(() => {
      void this.tick();
    }, pollIntervalMs());
    void this.tick();
    structuredLog("info", "ai_worker.started", {
      worker_id: this.workerId,
      poll_ms: pollIntervalMs(),
    });
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<AiTaskRunExecutionOutcome[]> {
    if (this.ticking) return [];
    this.ticking = true;
    const outcomes: AiTaskRunExecutionOutcome[] = [];
    try {
      for (let index = 0; index < maxRunsPerTick(); index += 1) {
        const outcome = await this.executor.processNext(this.workerId);
        if (outcome === "idle") break;
        outcomes.push(outcome);
        if (outcome !== "succeeded" && outcome !== "cancelled") {
          structuredLog(outcome === "lease_lost" ? "warn" : "info", "ai_worker.outcome", {
            worker_id: this.workerId,
            outcome,
          });
        }
      }
      return outcomes;
    } catch {
      structuredLog("error", "ai_worker.tick_failed", { worker_id: this.workerId });
      return outcomes;
    } finally {
      this.ticking = false;
    }
  }
}
