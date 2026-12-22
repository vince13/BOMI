#!/usr/bin/env node
/**
 * Apply inventory register UPDATE RLS (migration 0069).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set INVENTORY_0069_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.INVENTORY_0069_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "inventory_0069_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(root, "database/migrations/0069_inventory_register_update_rls.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const policies = await client.query(
    `SELECT pol.polname
       FROM pg_policy pol
       JOIN pg_class cls ON cls.oid = pol.polrelid
       JOIN pg_namespace nsp ON nsp.oid = cls.relnamespace
      WHERE nsp.nspname = 'public'
        AND cls.relname IN ('inventory_items', 'inventory_locations')
        AND pol.polname IN ('inventory_items_update', 'inventory_locations_update')`,
  );
  const names = new Set(policies.rows.map((row) => row.polname));
  const checks = {
    inventory_items_update: names.has("inventory_items_update"),
    inventory_locations_update: names.has("inventory_locations_update"),
  };
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "inventory_0069_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "inventory_0069_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "inventory_0069_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "inventory_0069_applied", ...after }));
    }
  }
} finally {
  await client.end();
}