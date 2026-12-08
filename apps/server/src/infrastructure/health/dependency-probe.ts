import { Client } from "pg";

export type DependencyProbeResult =
  | { ok: true; latencyMs: number }
  | { ok: false; reason: "not_enabled" | "missing_url" | "connection_failed"; detail?: string };

/**
 * Opens a real database connection when explicitly enabled.
 * Default off so load balancers do not treat env presence as live DB health.
 */
export async function probeDatabaseConnection(env: {
  BOMI_DEPENDENCY_PROBE?: string;
  DATABASE_URL?: string;
  DATABASE_URL_APP?: string;
}): Promise<DependencyProbeResult> {
  if (env.BOMI_DEPENDENCY_PROBE?.trim() !== "1") {
    return { ok: false, reason: "not_enabled" };
  }
  const databaseUrl = env.DATABASE_URL_APP?.trim() || env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return { ok: false, reason: "missing_url" };
  }
  const started = Date.now();
  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    await client.query("SELECT 1 AS probe");
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      reason: "connection_failed",
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}