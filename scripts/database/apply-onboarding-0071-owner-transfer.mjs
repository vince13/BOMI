#!/usr/bin/env node
/**
 * Apply onboarding owner transfer (migration 0071).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set ONBOARDING_0071_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.ONBOARDING_0071_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "onboarding_0071_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(
  root,
  "database/migrations/0071_onboarding_owner_transfer.sql",
);

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const table = await client.query(
    `SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'onboarding_session_owner_transfers'`,
  );
  const def = await client.query(
    `SELECT pg_catalog.pg_get_functiondef('bomi.enforce_onboarding_session_write()'::pg_catalog.regprocedure) AS def`,
  );
  const hasTable = table.rowCount > 0;
  const hasGuc = (def.rows[0]?.def ?? "").includes("bomi.onboarding_owner_transfer");
  return { ok: hasTable && hasGuc, hasTable, hasGuc };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "onboarding_0071_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "onboarding_0071_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "onboarding_0071_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "onboarding_0071_applied", ...after }));
    }
  }
} finally {
  await client.end();
}