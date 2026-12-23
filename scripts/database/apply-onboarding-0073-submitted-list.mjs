#!/usr/bin/env node
/**
 * Apply migration 0073 (onboarding_list_submitted_revisions).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || !approved) {
  console.error(
    JSON.stringify({
      event: "onboarding_0073_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sql = readFileSync(
  path.join(root, "database/migrations/0073_onboarding_submitted_revision_list.sql"),
  "utf8",
);

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();
try {
  await client.query(sql);
  const check = await client.query(
    `SELECT 1 FROM pg_catalog.pg_proc WHERE proname = 'onboarding_list_submitted_revisions'`,
  );
  if (check.rowCount !== 1) throw new Error("0073 function missing after apply");
  console.log(JSON.stringify({ event: "onboarding_0073_applied", ok: true }));
} finally {
  await client.end();
}