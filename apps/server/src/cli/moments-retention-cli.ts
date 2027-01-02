import { Client } from "pg";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import { ApiException } from "../api/api-exception";
import { structuredLog } from "../infrastructure/observability/structured-log";
import {
  momentsRetentionConfigFromEnv,
  runMomentsRetentionOnce,
} from "../modules/moments/application/moments-retention";

function maintenanceConnectionString(): string | null {
  const raw = process.env.DATABASE_URL_MAINTENANCE?.trim() ?? "";
  return raw || null;
}

function queryClient(client: Client): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params?: readonly unknown[],
    ) {
      const result = await client.query(sql, [...(params ?? [])]);
      return { rows: result.rows as Row[], rowCount: result.rowCount };
    },
  };
}

/**
 * BOMI Moments retention/deletion worker.
 * Usage: node dist/cli/moments-retention-cli.js [--once]
 * Requires DATABASE_URL_MAINTENANCE (login granted bomi_media_maintenance, NOINHERIT)
 * and private storage configuration (R2 private bucket or local disposable object dir).
 * Hosted scheduling is not assumed; run via an explicitly configured scheduled service.
 */
async function main(): Promise<void> {
  const once = process.argv.includes("--once");
  const connectionString = maintenanceConnectionString();
  if (!connectionString) {
    structuredLog("info", "worker.moments_retention_skipped", {
      reason: "maintenance_database_not_configured",
    });
    return;
  }
  const config = momentsRetentionConfigFromEnv(process.env);
  const client = new Client({ connectionString });
  try {
    await client.connect();
  } catch (error) {
    structuredLog("error", "worker.moments_retention_init_failed", {
      reason: error instanceof Error ? error.name : "connection_failed",
    });
    process.exitCode = 1;
    return;
  }
  let shuttingDown = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  const stop = () => {
    shuttingDown = true;
    if (timer) clearInterval(timer);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    const sessionClient = queryClient(client);
    const role = await sessionClient.query<{ ok: boolean }>(
      "SELECT pg_has_role(current_user, 'bomi_media_maintenance', 'MEMBER') AS ok",
    );
    if (role.rows[0]?.ok !== true) {
      structuredLog("error", "worker.moments_retention_skipped", {
        reason: "maintenance_role_not_granted",
      });
      process.exitCode = 1;
      return;
    }
    const runOnce = async () => {
      try {
        const summary = await runMomentsRetentionOnce(sessionClient, config);
        return summary;
      } catch (error) {
        structuredLog("error", "worker.moments_retention_run_failed", {
          reason:
            error instanceof ApiException
              ? error.code
              : error instanceof Error
                ? error.name
                : "unknown",
        });
        process.exitCode = 1;
        return null;
      }
    };
    if (once) {
      await runOnce();
      return;
    }
    structuredLog("info", "worker.moments_retention_started", {
      interval_seconds: config.intervalSeconds,
      batch_size: config.batchSize,
    });
    let running = false;
    const tick = async () => {
      if (shuttingDown || running) return;
      running = true;
      try {
        await runOnce();
      } finally {
        running = false;
      }
    };
    await tick();
    timer = setInterval(() => void tick(), config.intervalSeconds * 1000);
    await new Promise<void>((resolve) => {
      const finish = () => {
        if (timer) clearInterval(timer);
        resolve();
      };
      process.once("SIGTERM", finish);
      process.once("SIGINT", finish);
    });
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (require.main === module) {
  void main();
}
