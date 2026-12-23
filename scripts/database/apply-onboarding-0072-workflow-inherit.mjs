#!/usr/bin/env node
/**
 * Apply migration 0072 (workflow tenant scope inheritance + onboarding revision reviewer RLS).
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
      event: "onboarding_0072_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(
  root,
  "database/migrations/0072_workflow_tenant_scope_inheritance.sql",
);
const sql = readFileSync(migrationPath, "utf8");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();
try {
  await client.query(sql);
  const check = await client.query(
    `SELECT pg_catalog.pg_get_functiondef('bomi.current_actor_holds_workflow_permission(text,text,uuid)'::pg_catalog.regprocedure) AS def`,
  );
  const def = String(check.rows[0]?.def ?? "");
  if (!def.includes("workflow.approve") || !def.includes("scope_type IS DISTINCT FROM 'tenant'")) {
    throw new Error("0072 function patch verification failed");
  }
  console.log(JSON.stringify({ event: "onboarding_0072_applied", ok: true }));
} finally {
  await client.end();
}