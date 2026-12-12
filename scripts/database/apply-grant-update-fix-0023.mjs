#!/usr/bin/env node
/**
 * Apply 0023 (enforce_grant_administration: preserve provisioned_by on UPDATE).
 * Additive CREATE OR REPLACE. Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(
    JSON.stringify({
      event: "grant_update_0023_refused",
      reason: "HOSTED_EXECUTION_APPROVED=1 required",
    }),
  );
  process.exit(2);
}
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error(
    JSON.stringify({ event: "grant_update_0023_refused", reason: "DATABASE_ADMIN_URL required" }),
  );
  process.exit(2);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sql = readFileSync(
  path.join(root, "database/migrations/0023_grant_provisioned_by_update_fix.sql"),
  "utf8",
);
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(sql);
  const check = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'enforce_grant_administration'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const def = check.rows[0]?.def ?? "";
  if (!/IF CURRENT_USER = 'bomi_app' AND TG_OP = 'INSERT' THEN/.test(def)) {
    throw new Error("post-apply check failed: provisioned_by UPDATE guard not present");
  }
  await client.query("COMMIT");
  console.log(
    JSON.stringify({ event: "grant_update_0023_ok", check: "provisioned_by_preserved_on_update" }),
  );
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(JSON.stringify({ event: "grant_update_0023_fail", reason: error.message }));
  process.exitCode = 1;
} finally {
  await client.end();
}
