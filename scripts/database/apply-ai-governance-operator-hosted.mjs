#!/usr/bin/env node
/**
 * Apply AI governance SQL (0075, 0076, 039, 0077) on hosted Supabase.
 * Hosted postgres cannot replace worker-owner functions directly; we temporarily
 * transfer those definitions to postgres, apply as postgres, then migration SQL
 * restores owner bindings.
 *
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "ai_governance_operator_refused", need: ["HOSTED_EXECUTION_APPROVED=1"] }));
  process.exit(2);
}

const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error(JSON.stringify({ event: "ai_governance_operator_refused", need: ["DATABASE_ADMIN_URL"] }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const steps = [
  { id: "0075", file: "database/migrations/0075_ai_platform_governance.sql" },
  { id: "0076", file: "database/migrations/0076_ai_schedule_catchup_clamp.sql" },
  { id: "039", file: "database/policies/039_ai_platform_governance_rls.sql" },
  { id: "0077", file: "database/migrations/0077_ai_provider_connection_update.sql" },
];

/** Functions 0075 replaces that may still be owned by bomi_ai_task_worker_owner after 0074. */
const BOMI_FUNCTIONS_0075_REPLACE = [
  "reject_invalid_ai_permission",
  "create_ai_task_run",
  "set_ai_default_model",
  "record_ai_provider_connection_test",
  "read_ai_connection_test_target",
];

const BOMI_FUNCTIONS_0076_REPLACE = ["run_ai_analysis_schedule"];

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

function log(event, detail = {}) {
  console.log(JSON.stringify({ event, ...detail }));
}

function readSql(relPath) {
  return readFileSync(path.join(root, relPath), "utf8");
}

const OWNER_SEGMENT_START = "-- Extend the AI permission grant guard";

function sql0075BodyWithoutPermissionInsert() {
  const full = readSql("database/migrations/0075_ai_platform_governance.sql");
  const start = full.indexOf(OWNER_SEGMENT_START);
  if (start < 0) throw new Error("0075 body marker not found");
  return full.slice(start).trim();
}

async function probe() {
  const identity = await client.query(
    `SELECT current_user, session_user, current_setting('server_version') AS server_version`,
  );
  const row = identity.rows[0];
  const superRow = await client.query(`SELECT rolsuper FROM pg_roles WHERE rolname = current_user`);
  return {
    current_user: row.current_user,
    session_user: row.session_user,
    server_version: row.server_version,
    rolsuper: superRow.rows[0]?.rolsuper ?? null,
  };
}

async function transferBomiWorkerFunctionsToPostgres(functionNames) {
  const found = await client.query(
    `SELECT n.nspname AS schema_name,
            p.proname AS function_name,
            pg_catalog.pg_get_function_identity_arguments(p.oid) AS args
       FROM pg_catalog.pg_proc p
       JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
       JOIN pg_catalog.pg_roles owner ON owner.oid = p.proowner
      WHERE owner.rolname = 'bomi_ai_task_worker_owner'
        AND n.nspname = 'bomi'
        AND p.proname = ANY($1::text[])`,
    [functionNames],
  );
  const transferred = [];
  for (const row of found.rows) {
    const ident = `${row.schema_name}.${row.function_name}(${row.args})`;
    await client.query(`ALTER FUNCTION ${ident} OWNER TO postgres`);
    transferred.push(ident);
  }
  return transferred;
}

const PERMISSION_INSERT_0075 = `INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111201', 'ai.test_providers', 'Test AI provider connections', 'shared', 'Send a small synthetic, non-business request through one active business-owned AI provider connection and record the outcome. The test never performs an operational action and never stores provider output.'),
  ('11111111-1111-4111-8111-111111111202', 'ai.manage_budgets', 'Manage AI usage budgets', 'shared', 'Create, update and archive monthly AI usage budgets at one organisational node. Budgets may warn or block new analysis runs; they never approve business actions.'),
  ('11111111-1111-4111-8111-111111111203', 'ai.manage_schedules', 'Manage AI analysis schedules', 'shared', 'Create, pause and trigger recurring AI analysis schedules at one organisational node. Schedules only queue advisory analysis runs; they do not approve or apply anything.'),
  ('11111111-1111-4111-8111-111111111204', 'ai.submit_workflow', 'Send reviewed AI findings to workflow', 'shared', 'Create an ordinary submitted workflow task from a reviewed AI recommendation. The actor must also hold workflow.submit at the same node; workflow approvers decide the task.'),
  ('11111111-1111-4111-8111-111111111205', 'ai.view_usage', 'View AI usage and cost', 'shared', 'Read token, estimated cost and budget progress information for AI runs at one organisational node.')
ON CONFLICT (id) DO NOTHING`;

async function ensure0075Permissions() {
  const existing = await client.query(
    `SELECT count(*)::int AS n FROM permissions
     WHERE code IN ('ai.test_providers','ai.manage_budgets','ai.manage_schedules','ai.submit_workflow','ai.view_usage')`,
  );
  if ((existing.rows[0]?.n ?? 0) >= 5) {
    return { skipped: true, count: existing.rows[0].n };
  }
  await client.query(PERMISSION_INSERT_0075);
  return { skipped: false };
}

try {
  const before = await probe();
  log("ai_governance_operator_probe", before);

  const permissions = await ensure0075Permissions();
  log("ai_governance_operator_permissions", permissions);

  const xfer75 = await transferBomiWorkerFunctionsToPostgres(BOMI_FUNCTIONS_0075_REPLACE);
  log("ai_governance_operator_transfer_functions", { step: "0075", count: xfer75.length, functions: xfer75 });

  log("ai_governance_operator_apply_start", { step: "0075", as: "postgres" });
  await client.query(sql0075BodyWithoutPermissionInsert());
  log("ai_governance_operator_apply_done", { step: "0075" });

  const xfer76 = await transferBomiWorkerFunctionsToPostgres(BOMI_FUNCTIONS_0076_REPLACE);
  log("ai_governance_operator_transfer_functions", { step: "0076", count: xfer76.length, functions: xfer76 });

  for (const step of steps.filter((s) => s.id !== "0075")) {
    log("ai_governance_operator_apply_start", { step: step.id, as: "postgres" });
    await client.query(readSql(step.file));
    log("ai_governance_operator_apply_done", { step: step.id });
  }

  log("ai_governance_operator_complete", { ok: true });
} catch (error) {
  log("ai_governance_operator_failed", {
    code: error.code,
    message: String(error.message ?? error).slice(0, 500),
  });
  process.exitCode = 1;
} finally {
  await client.end();
}