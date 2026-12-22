#!/usr/bin/env node
/**
 * Apply inventory archive + SKU columns (migration 0068).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set INVENTORY_0068_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.INVENTORY_0068_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "inventory_0068_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(root, "database/migrations/0068_inventory_archive_and_sku.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const itemCol = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'inventory_items' AND column_name = 'archived_at'`,
  );
  const skuCol = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'inventory_items' AND column_name = 'sku'`,
  );
  const locCol = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'inventory_locations' AND column_name = 'archived_at'`,
  );
  const checks = {
    items_archived_at: itemCol.rows[0].n === 1,
    items_sku: skuCol.rows[0].n === 1,
    locations_archived_at: locCol.rows[0].n === 1,
  };
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "inventory_0068_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "inventory_0068_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "inventory_0068_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "inventory_0068_applied", ...after }));
    }
  }
} finally {
  await client.end();
}