#!/usr/bin/env node
/**
 * Verify AI platform governance SQL on hosted Postgres (0075, 0076, policy 039, 0077).
 *
 * Hosted **apply** must use the reviewed operator wrapper (see
 * docs/implementation/ai-platform-governance/09-migration-security-and-rls.md).
 * Direct apply via DATABASE_ADMIN_URL fails on function ownership / SET ROLE.
 *
 *   AI_GOVERNANCE_VERIFY_ONLY=1 DATABASE_ADMIN_URL='postgresql://…' node …
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED === "1" && process.env.AI_GOVERNANCE_VERIFY_ONLY !== "1") {
  console.error(
    JSON.stringify({
      event: "ai_governance_migrations_apply_disabled",
      message:
        "Use the reviewed operator wrapper to apply 0075, 0076, 039 and 0077 on hosted Supabase. This script verifies only.",
      documentation:
        "docs/implementation/ai-platform-governance/09-migration-security-and-rls.md",
    }),
  );
  process.exit(2);
}

const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error(
    JSON.stringify({
      event: "ai_governance_migrations_refused",
      need: ["DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const tableNames = [
  "ai_provider_connection_tests",
  "ai_default_models",
  "ai_usage_budgets",
  "ai_analysis_schedules",
  "ai_analysis_schedule_runs",
  "ai_finding_workflow_links",
];

const client = new pg.Client({
  connectionString: url,
  ...poolerPgClientOptions(url),
  ssl: pgSslOption(),
});
await client.connect();

async function verify() {
  const tables = await client.query(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
    [tableNames],
  );
  let catchupClamp = false;
  try {
    const catchup = await client.query(
      `SELECT pg_catalog.pg_get_functiondef(
         'bomi.run_ai_analysis_schedule(uuid,timestamptz)'::pg_catalog.regprocedure
       ) AS def`,
    );
    const def = catchup.rows[0]?.def ?? "";
    catchupClamp = def.includes("catchup_max_age") && def.includes("catchup_clamped");
  } catch {
    catchupClamp = false;
  }
  const policies = await client.query(
    `SELECT COUNT(*)::int AS n FROM pg_policies
     WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
    [tableNames],
  );
  let updateConnection = false;
  try {
    await client.query(
      `SELECT pg_catalog.pg_get_functiondef(
         'bomi.update_ai_provider_connection(uuid,text,text,text[],jsonb)'::pg_catalog.regprocedure
       ) AS def`,
    );
    updateConnection = true;
  } catch {
    updateConnection = false;
  }
  return {
    tables_ok: tables.rows.length === 6,
    policy_count: policies.rows[0]?.n ?? 0,
    catchup_clamp_in_run_schedule: catchupClamp,
    update_connection_fn: updateConnection,
  };
}

try {
  const state = await verify();
  const ok =
    state.tables_ok &&
    state.policy_count === 6 &&
    state.catchup_clamp_in_run_schedule &&
    state.update_connection_fn;
  console.log(JSON.stringify({ event: "ai_governance_migrations_verify", ok, ...state }));
  process.exitCode = ok ? 0 : 1;
} finally {
  await client.end();
}