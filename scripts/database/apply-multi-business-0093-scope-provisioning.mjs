#!/usr/bin/env node
/** Apply 0093 scope + provisioning. MULTI_BUSINESS_0093_VERIFY_ONLY=1 for verify. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.MULTI_BUSINESS_0093_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "multi_business_0093_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0093_multi_business_scope_and_provisioning.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const table = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_name = 'business_activation_requests'`,
  );
  const rls = await client.query(
    `SELECT c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'business_activation_requests'`,
  );
  const fn = await client.query(
    `SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND proname IN (
          'scope_within_operating_business',
          'scope_business_id',
          'actor_may_initiate_business_activation',
          'provision_independent_tenant_for_initiator',
          'record_business_activation_audit'
        )
      ORDER BY proname`,
  );
  const fnNames = fn.rows.map((r) => r.proname);
  const expected = [
    "scope_within_operating_business",
    "scope_business_id",
    "actor_may_initiate_business_activation",
    "provision_independent_tenant_for_initiator",
    "record_business_activation_audit",
  ];
  return {
    ok:
      table.rows.length > 0 &&
      rls.rows[0]?.relrowsecurity &&
      rls.rows[0]?.relforcerowsecurity &&
      fnNames.length === expected.length,
    business_activation_requests: table.rows.length > 0,
    rls_force: Boolean(rls.rows[0]?.relrowsecurity && rls.rows[0]?.relforcerowsecurity),
    functions: fnNames,
    missing_functions: expected.filter((n) => !fnNames.includes(n)),
  };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(
      JSON.stringify({
        event: before.ok ? "multi_business_0093_verify_ok" : "multi_business_0093_verify_fail",
        ...before,
      }),
    );
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "multi_business_0093_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "multi_business_0093_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "multi_business_0093_applied", after }));
} finally {
  await client.end();
}