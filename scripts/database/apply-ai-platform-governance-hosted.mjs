#!/usr/bin/env node
/**
 * Hosted apply/verify for AI platform governance migrations 0075, 0076 and policy 039.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL for apply.
 * Set AI_GOVERNANCE_VERIFY_ONLY=1 for read-only post-check without applying.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.AI_GOVERNANCE_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "ai_governance_hosted_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0075_ai_platform_governance.sql",
  "database/migrations/0076_ai_schedule_catchup_clamp.sql",
  "database/policies/039_ai_platform_governance_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const tables = await client.query(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename = ANY($1::text[])`,
    [[
      "ai_provider_connection_tests",
      "ai_default_models",
      "ai_usage_budgets",
      "ai_analysis_schedules",
      "ai_analysis_schedule_runs",
      "ai_finding_workflow_links",
    ]],
  );
  const catchup = await client.query(
    `SELECT pg_catalog.pg_get_functiondef('bomi.run_ai_analysis_schedule(uuid,timestamptz)'::pg_catalog.regprocedure) AS def`,
  );
  const def = catchup.rows[0]?.def ?? "";
  const policies = await client.query(
    `SELECT COUNT(*)::int AS n FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = ANY($1::text[])`,
    [[
      "ai_provider_connection_tests",
      "ai_default_models",
      "ai_usage_budgets",
      "ai_analysis_schedules",
      "ai_analysis_schedule_runs",
      "ai_finding_workflow_links",
    ]],
  );
  return {
    tables_ok: tables.rows.length === 6,
    policy_count: policies.rows[0]?.n ?? 0,
    catchup_clamp_in_run_schedule: def.includes("catchup_max_age") && def.includes("catchup_clamped"),
  };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "ai_governance_hosted_verify", ...before }));
    process.exitCode =
      before.tables_ok && before.policy_count === 6 && before.catchup_clamp_in_run_schedule ? 0 : 1;
  } else if (
    before.tables_ok &&
    before.policy_count === 6 &&
    before.catchup_clamp_in_run_schedule
  ) {
    console.log(JSON.stringify({ event: "ai_governance_hosted_skip", reason: "already_applied", ...before }));
  } else {
    for (const rel of files) {
      const sql = readFileSync(path.join(root, rel), "utf8");
      await client.query(sql);
      console.log(JSON.stringify({ event: "ai_governance_hosted_applied", file: rel }));
    }
    const after = await verify();
    console.log(JSON.stringify({ event: "ai_governance_hosted_done", ...after }));
    process.exitCode =
      after.tables_ok && after.policy_count === 6 && after.catchup_clamp_in_run_schedule ? 0 : 1;
  }
} finally {
  await client.end();
}