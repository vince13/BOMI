#!/usr/bin/env node
/** Patch enforce_supply_write for procurement supplier updates. FORMS_0090_VERIFY_ONLY=1 to verify. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.FORMS_0090_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "forms_0090_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0090_procurement_supplier_register_supply_write.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const fn = await client.query(
    `SELECT pg_catalog.pg_get_functiondef('bomi.enforce_supply_write()'::pg_catalog.regprocedure) AS def`,
  );
  const def = fn.rows[0]?.def ?? "";
  return { ok: def.includes("bomi.procurement_supplier_register") };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: before.ok ? "forms_0090_verify_ok" : "forms_0090_verify_fail", ...before }));
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(JSON.stringify({ event: "forms_0090_already_applied", ...before }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "forms_0090_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "forms_0090_applied", after }));
} finally {
  await client.end();
}