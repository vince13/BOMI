#!/usr/bin/env node
/** Apply 0094 Model A grant reconciliation. MULTI_BUSINESS_0094_VERIFY_ONLY=1 for read-only check. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.MULTI_BUSINESS_0094_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "multi_business_0094_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0094_model_a_activation_grant_reconciliation.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const starter = await client.query(
    `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'model_a_starter_self_grant_allowed'`,
  );
  const onboard = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'onboarding_activation_grant_allowed'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const def = onboard.rows[0]?.def ?? "";
  const initiatePath = def.includes("shared.initiate_business_activation");
  const grantWrite = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'grant_write_allowed'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const gw = grantWrite.rows[0]?.def ?? "";
  const modelABranch = gw.includes("model_a_starter_self_grant_allowed");
  return {
    ok: starter.rowCount > 0 && initiatePath && modelABranch,
    model_a_starter_fn: starter.rowCount > 0,
    onboarding_initiate_path: initiatePath,
    grant_write_model_a_branch: modelABranch,
  };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(
      JSON.stringify({
        event: before.ok ? "multi_business_0094_verify_ok" : "multi_business_0094_verify_fail",
        ...before,
      }),
    );
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "multi_business_0094_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "multi_business_0094_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "multi_business_0094_applied", after }));
} finally {
  await client.end();
}