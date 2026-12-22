#!/usr/bin/env node
/**
 * Apply inventory register supply-write patch (migration 0070).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set INVENTORY_0070_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.INVENTORY_0070_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "inventory_0070_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(
  root,
  "database/migrations/0070_inventory_register_supply_write.sql",
);

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const row = await client.query(
    `SELECT pg_catalog.pg_get_functiondef('bomi.enforce_supply_write()'::pg_catalog.regprocedure) AS def`,
  );
  const def = row.rows[0]?.def ?? "";
  const ok = def.includes("bomi.inventory_register");
  return { ok, has_inventory_register_guc: ok };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "inventory_0070_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "inventory_0070_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "inventory_0070_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "inventory_0070_applied", ...after }));
    }
  }
} finally {
  await client.end();
}