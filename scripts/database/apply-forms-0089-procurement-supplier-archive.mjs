#!/usr/bin/env node
/** Apply 0089 supplier archive columns. FORMS_0089_VERIFY_ONLY=1 for read-only check. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.FORMS_0089_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "forms_0089_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0089_procurement_supplier_archive.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const cols = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'procurement_suppliers'
        AND column_name IN ('archived_at', 'archived_by')`,
  );
  const idx = await client.query(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'procurement_suppliers'
        AND indexname = 'procurement_suppliers_active_name_uidx'`,
  );
  const ok = cols.rows.length === 2 && idx.rows.length === 1;
  return { ok, columns: cols.rows.map((r) => r.column_name).sort() };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: before.ok ? "forms_0089_verify_ok" : "forms_0089_verify_fail", ...before }));
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "forms_0089_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "forms_0089_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "forms_0089_applied", after }));
} finally {
  await client.end();
}