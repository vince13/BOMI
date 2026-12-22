#!/usr/bin/env node
/**
 * Apply commerce limited availability status (migration 0057).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set COMMERCE_0057_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.COMMERCE_0057_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "commerce_0057_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(root, "database/migrations/0057_commerce_limited_availability.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const constraint = await client.query(
    `SELECT pg_get_constraintdef(c.oid) AS def
       FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public'
        AND t.relname = 'commerce_availability'
        AND c.conname = 'commerce_availability_availability_status_check'
        AND c.contype = 'c'`,
  );
  const def = constraint.rows[0]?.def ?? "";
  const checks = {
    constraint_present: constraint.rowCount === 1,
    allows_limited: def.includes("'limited'"),
  };
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks, constraint_def: def || null };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "commerce_0057_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "commerce_0057_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "commerce_0057_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "commerce_0057_applied", ...after }));
    }
  }
} finally {
  await client.end();
}