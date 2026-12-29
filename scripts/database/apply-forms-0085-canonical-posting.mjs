#!/usr/bin/env node
/** Apply 0085 forms canonical posting + multi-line PO. FORMS_0085_VERIFY_ONLY=1 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0085_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0085_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = "database/migrations/0085_forms_canonical_posting_procurement_po.sql";
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const tables = await client.query(
    `SELECT relname FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relname IN (
         'procurement_purchase_orders',
         'procurement_purchase_order_lines',
         'form_posting_attempts'
       )`,
  );
  const ok = tables.rows.length === 3;
  console.log(JSON.stringify({ event: ok ? "forms_0085_verify_ok" : "forms_0085_verify_fail", ok }));
  process.exit(ok ? 0 : 1);
}

if (verifyOnly) await verify();
else {
  await client.query(readFileSync(path.join(root, sqlPath), "utf8"));
  console.log(JSON.stringify({ event: "forms_0085_applied", path: sqlPath }));
  await verify();
}
await client.end();