#!/usr/bin/env node
/** Apply 0091 procurement supplier UPDATE RLS. FORMS_0091_VERIFY_ONLY=1 for verify. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.FORMS_0091_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "forms_0091_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0091_procurement_supplier_update_rls.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const grant = await client.query(
    `SELECT privilege_type
       FROM information_schema.table_privileges
      WHERE grantee = 'bomi_app'
        AND table_schema = 'public'
        AND table_name = 'procurement_suppliers'
        AND privilege_type = 'UPDATE'`,
  );
  const policy = await client.query(
    `SELECT polname FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relname = 'procurement_suppliers' AND p.polname = 'procurement_suppliers_update'`,
  );
  return { ok: grant.rows.length > 0 && policy.rows.length > 0 };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: before.ok ? "forms_0091_verify_ok" : "forms_0091_verify_fail", ...before }));
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "forms_0091_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "forms_0091_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "forms_0091_applied", after }));
} finally {
  await client.end();
}