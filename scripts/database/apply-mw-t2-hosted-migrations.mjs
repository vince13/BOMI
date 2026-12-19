#!/usr/bin/env node
/**
 * Apply MW-T2 migrations 0051 + 0052 on hosted Supabase (owner gate).
 * MW_T2_VERIFY_ONLY=1 — post-apply or pre-check verify without DDL.
 */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.MW_T2_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const projectRef = process.env.SUPABASE_PROJECT_REF?.trim() ?? "wadhuazwjgyvdcfceunu";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url) {
  console.error(JSON.stringify({ event: "mw_t2_apply_refused", reason: "DATABASE_ADMIN_URL missing" }));
  process.exit(2);
}
if (!url.includes(projectRef)) {
  console.error(
    JSON.stringify({ event: "mw_t2_apply_refused", reason: "project_ref_mismatch", expected: projectRef }),
  );
  process.exit(2);
}
if (!verifyOnly && !approved) {
  console.error(
    JSON.stringify({ event: "mw_t2_apply_refused", reason: "HOSTED_EXECUTION_APPROVED=1 required" }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrations = [
  "database/migrations/0051_tenant_display_timezone_workforce_unique.sql",
  "database/migrations/0052_workforce_audit_record_function.sql",
];

async function verifyMwT2(client) {
  const checks = [];
  const cols = await client.query(
    `SELECT column_name, column_default
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'tenants'
        AND column_name IN ('display_time_zone', 'display_time_zone_label')
      ORDER BY column_name`,
  );
  checks.push({
    id: "0051_tenant_columns",
    ok: cols.rows.length === 2,
    detail: cols.rows.map((r) => r.column_name),
  });

  const indexes = await client.query(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname IN (
          'departments_name_active_per_scope',
          'teams_name_active_per_department',
          'positions_name_active_per_scope'
        )
      ORDER BY indexname`,
  );
  checks.push({
    id: "0051_unique_indexes",
    ok: indexes.rows.length === 3,
    detail: indexes.rows.map((r) => r.indexname),
  });

  const functions = await client.query(
    `SELECT p.proname, p.prosecdef, pg_get_userbyid(p.proowner) AS owner,
            has_function_privilege('bomi_app', p.oid, 'EXECUTE') AS app_exec,
            has_function_privilege('bomi_login', p.oid, 'EXECUTE') AS login_exec
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname IN ('record_workforce_audit', 'workforce_audit_event_allowed')`,
  );
  const auditFn = functions.rows.find((r) => r.proname === "record_workforce_audit");
  const allowFn = functions.rows.find((r) => r.proname === "workforce_audit_event_allowed");
  checks.push({
    id: "0052_record_workforce_audit",
    ok: Boolean(auditFn?.prosecdef && auditFn?.app_exec === true && auditFn?.login_exec === false),
    detail: auditFn,
  });
  checks.push({
    id: "0052_whitelist_helper",
    ok: Boolean(allowFn?.app_exec === true),
    detail: allowFn,
  });

  if (allowFn) {
    const whitelist = await client.query(
      `SELECT bomi.workforce_audit_event_allowed('workforce.department.updated', 'department') AS ok_valid,
              bomi.workforce_audit_event_allowed('workforce.forged', 'department') AS ok_forged`,
    );
    checks.push({
      id: "0052_whitelist_logic",
      ok: whitelist.rows[0]?.ok_valid === true && whitelist.rows[0]?.ok_forged === false,
      detail: whitelist.rows[0],
    });
  } else {
    checks.push({ id: "0052_whitelist_logic", ok: false, detail: "missing helper" });
  }

  const ok = checks.every((c) => c.ok);
  return { ok, checks };
}

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

try {
  if (verifyOnly) {
    const result = await verifyMwT2(client);
    console.log(JSON.stringify({ event: "mw_t2_verify", ts: new Date().toISOString(), ...result }, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  const pre = await verifyMwT2(client);
  if (pre.ok) {
    console.log(
      JSON.stringify({
        event: "mw_t2_apply_skip",
        reason: "already_verified",
        ts: new Date().toISOString(),
        checks: pre.checks,
      }),
    );
    process.exit(0);
  }

  await client.query("BEGIN");
  const started = new Date().toISOString();
  try {
    for (const file of migrations) {
      const sql = readFileSync(path.join(root, file), "utf8");
      const sha = createHash("sha256").update(sql).digest("hex").slice(0, 12);
      process.stderr.write(`apply ${path.basename(file)} sha256_${sha}...\n`);
      await client.query(sql);
    }
    const inTxn = await verifyMwT2(client);
    if (!inTxn.ok) {
      throw Object.assign(new Error("in-transaction verify failed"), { verify: inTxn });
    }
    await client.query("COMMIT");
    const post = await verifyMwT2(client);
    console.log(
      JSON.stringify(
        {
          event: "mw_t2_migrations_applied",
          ok: true,
          project_ref: projectRef,
          started_at: started,
          committed_at: new Date().toISOString(),
          migrations: migrations.map((m) => path.basename(m)),
          transaction: "committed",
          verify: post,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    await client.query("ROLLBACK");
    console.error(
      JSON.stringify({
        event: "mw_t2_migrations_failed",
        ok: false,
        project_ref: projectRef,
        error: error instanceof Error ? error.message : String(error),
        verify: error.verify ?? null,
        transaction: "rolled_back",
      }),
    );
    process.exit(1);
  }
} finally {
  await client.end();
}