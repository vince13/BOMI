#!/usr/bin/env node
/**
 * Apply recruitment application archive columns (migration 0067).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Set RECRUITMENT_0067_VERIFY_ONLY=1 for read-only check.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.RECRUITMENT_0067_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "recruitment_0067_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationPath = path.join(root, "database/migrations/0067_recruitment_application_archive.sql");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const column = await client.query(
    `SELECT count(*)::int AS n
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'recruitment_applications'
        AND column_name = 'archived_at'`,
  );
  const index = await client.query(
    `SELECT to_regclass('public.recruitment_applications_archive_idx') IS NOT NULL AS present`,
  );
  const checks = {
    archived_at_column: column.rows[0].n === 1,
    archive_index: index.rows[0].present === true,
  };
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "recruitment_0067_verify", ...before }));
    process.exitCode = before.ok ? 0 : 1;
  } else if (before.ok) {
    console.log(JSON.stringify({ event: "recruitment_0067_already_applied", ...before }));
  } else {
    await client.query(readFileSync(migrationPath, "utf8"));
    const after = await verify();
    if (!after.ok) {
      console.error(JSON.stringify({ event: "recruitment_0067_failed", ...after }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ event: "recruitment_0067_applied", ...after }));
    }
  }
} finally {
  await client.end();
}