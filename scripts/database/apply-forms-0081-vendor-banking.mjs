#!/usr/bin/env node
/**
 * Apply 0081 expense vendor banking + form_public_vendors columns to hosted.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * FORMS_0081_VERIFY_ONLY=1 verifies only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0081_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0081_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = "database/migrations/0081_expense_vendor_banking_and_payment_reference.sql";

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const columns = await client.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'expense_vendors'
        AND column_name IN ('account_number', 'bank')
      ORDER BY column_name`,
  );
  const fn = await client.query(
    `SELECT pg_get_function_result(p.oid) AS result_type
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname = 'form_public_vendors'`,
  );
  const out = {
    event: "forms_0081_verify",
    vendor_columns: columns.rows.map((row) => row.column_name),
    form_public_vendors_returns_banking:
      fn.rows[0]?.result_type?.includes("account_number") === true,
  };
  console.log(JSON.stringify(out, null, 2));
  const ok =
    columns.rows.length === 2 && out.form_public_vendors_returns_banking === true;
  if (!ok) process.exit(1);
}

if (verifyOnly) {
  await verify();
  await client.end();
  process.exit(0);
}

const sql = readFileSync(path.join(root, sqlPath), "utf8");
await client.query(sql);
await verify();
await client.end();
console.log(JSON.stringify({ event: "forms_0081_applied", file: sqlPath }));