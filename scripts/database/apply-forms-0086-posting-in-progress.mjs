#!/usr/bin/env node
/** Apply 0086 posting_in_progress status + enforce_form_instance_write. FORMS_0086_VERIFY_ONLY=1 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0086_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0086_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = "database/migrations/0086_forms_posting_in_progress.sql";
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const status = await client.query(
    `SELECT pg_get_constraintdef(oid) AS def
       FROM pg_constraint
      WHERE conname = 'form_instances_status_check'`,
  );
  const def = status.rows[0]?.def ?? "";
  const ok = def.includes("posting_in_progress");
  console.log(
    JSON.stringify({
      event: ok ? "forms_0086_verify_ok" : "forms_0086_verify_fail",
      ok,
    }),
  );
  process.exit(ok ? 0 : 1);
}

if (verifyOnly) await verify();
else {
  await client.query(readFileSync(path.join(root, sqlPath), "utf8"));
  console.log(JSON.stringify({ event: "forms_0086_applied", path: sqlPath }));
  await verify();
}
await client.end();