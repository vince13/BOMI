#!/usr/bin/env node
/**
 * Read-only post-migration checks for AI platform governance (0075, 0076, 039).
 *
 * Hosted application of SQL must use the separately reviewed operator-wrapper
 * procedure — this script does not apply migrations or policies.
 *
 * Verification only (deliberate configuration; does not read .env.local):
 *   AI_GOVERNANCE_VERIFY_ONLY=1 \
 *   AI_GOVERNANCE_VERIFY_DATABASE_URL='postgresql://…' \
 *   node scripts/database/apply-ai-platform-governance-hosted.mjs
 *
 * Optional TLS bypass for pooler chain issues (set explicitly; not loaded from files):
 *   SUPABASE_POOLER_SSL_NO_VERIFY=1
 */
import pg from "pg";

function refuse(event, details) {
  console.error(JSON.stringify({ event, ...details }));
  process.exit(2);
}

if (process.env.HOSTED_EXECUTION_APPROVED === "1") {
  refuse("ai_governance_hosted_apply_disabled", {
    message:
      "This helper cannot apply hosted SQL. Use the reviewed operator-wrapper procedure for 0075, 0076 and 039.",
    documentation:
      "docs/implementation/ai-platform-governance/11-deployment-rollback-and-activation.md",
  });
}

if (process.env.AI_GOVERNANCE_VERIFY_ONLY !== "1") {
  refuse("ai_governance_hosted_refused", {
    need: ["AI_GOVERNANCE_VERIFY_ONLY=1"],
    note: "Apply mode is disabled. Hosted migration uses the operator wrapper only.",
  });
}

const url = process.env.AI_GOVERNANCE_VERIFY_DATABASE_URL?.trim();
if (!url) {
  refuse("ai_governance_hosted_refused", {
    need: ["AI_GOVERNANCE_VERIFY_DATABASE_URL"],
    note: "Set the verification target explicitly in the shell. .env.local is not read.",
  });
}

function pgSslOption() {
  return process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1"
    ? { rejectUnauthorized: false }
    : undefined;
}

function describeConnectionTarget(connectionString) {
  const normalized = connectionString.trim().replace(/^postgresql:/, "postgres:");
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return { parse_ok: false };
  }
  const database = parsed.pathname.replace(/^\//, "") || "postgres";
  return {
    parse_ok: true,
    host: parsed.hostname,
    port: parsed.port || "5432",
    database,
    user: parsed.username ? parsed.username : "(none)",
  };
}

const targetDescriptor = describeConnectionTarget(url);
if (!targetDescriptor.parse_ok) {
  refuse("ai_governance_hosted_refused", { message: "AI_GOVERNANCE_VERIFY_DATABASE_URL is not a valid URL" });
}

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const identity = await client.query(
    `SELECT current_database() AS database, current_user AS role,
            pg_catalog.inet_server_addr()::text AS server_addr,
            pg_catalog.inet_server_port() AS server_port`,
  );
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
    `SELECT pg_catalog.pg_get_functiondef(
       'bomi.run_ai_analysis_schedule(uuid,timestamptz)'::pg_catalog.regprocedure
     ) AS def`,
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
    configured_target: targetDescriptor,
    connected_as: identity.rows[0] ?? null,
    tables_ok: tables.rows.length === 6,
    policy_count: policies.rows[0]?.n ?? 0,
    catchup_clamp_in_run_schedule:
      def.includes("catchup_max_age") && def.includes("catchup_clamped"),
  };
}

try {
  const result = await verify();
  const ok =
    result.tables_ok && result.policy_count === 6 && result.catchup_clamp_in_run_schedule;
  console.log(JSON.stringify({ event: "ai_governance_hosted_verify", ok, ...result }));
  process.exitCode = ok ? 0 : 1;
} finally {
  await client.end();
}