#!/usr/bin/env node
/**
 * Apply 0083 daily expense purchase date editable on draft/clarification.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * FORMS_0083_VERIFY_ONLY=1 verifies only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0083_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0083_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = "database/migrations/0083_daily_expense_purchase_date_editable_draft.sql";

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const fn = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname = 'enforce_daily_expense_lock'`,
  );
  const def = fn.rows[0]?.def ?? "";
  const ok =
    def.includes("clarification_required") &&
    def.includes("serial must be regenerated when the purchase date changes");
  console.log(JSON.stringify({ event: ok ? "forms_0083_verify_ok" : "forms_0083_verify_fail", ok }));
  process.exit(ok ? 0 : 1);
}

if (verifyOnly) {
  await verify();
}

const sql = readFileSync(path.join(root, sqlPath), "utf8");
await client.query(sql);
console.log(JSON.stringify({ event: "forms_0083_applied", path: sqlPath }));
await verify();
await client.end();