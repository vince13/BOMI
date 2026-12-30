#!/usr/bin/env node
/** Apply 0092 multi-business operating context. MULTI_BUSINESS_0092_VERIFY_ONLY=1 for verify. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.MULTI_BUSINESS_0092_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "multi_business_0092_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0092_multi_business_operating_context.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const perms = await client.query(
    `SELECT code FROM permissions
      WHERE code IN ('shared.initiate_business_activation', 'shared.view_group_reporting')
      ORDER BY code`,
  );
  const codes = perms.rows.map((r) => r.code);
  const fn = await client.query(
    `SELECT proname FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi'
       AND proname IN ('authorised_operating_contexts', 'actor_may_operate_business')`,
  );
  const fnNames = fn.rows.map((r) => r.proname);
  return {
    ok: codes.length === 2 && fnNames.length === 2,
    permission_codes: codes,
    functions: fnNames,
    missing_permissions: ["shared.initiate_business_activation", "shared.view_group_reporting"].filter(
      (c) => !codes.includes(c),
    ),
    missing_functions: ["authorised_operating_contexts", "actor_may_operate_business"].filter(
      (n) => !fnNames.includes(n),
    ),
  };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(
      JSON.stringify({
        event: before.ok ? "multi_business_0092_verify_ok" : "multi_business_0092_verify_fail",
        ...before,
      }),
    );
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "multi_business_0092_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "multi_business_0092_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "multi_business_0092_applied", after }));
} finally {
  await client.end();
}