#!/usr/bin/env node
/** Apply 0021 onboarding activation grant bypass. Requires DATABASE_ADMIN_URL. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error("HOSTED_EXECUTION_APPROVED=1 required for hosted DDL");
  process.exit(2);
}
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const rel = "database/migrations/0021_onboarding_activation_grants.sql";
const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  const pre = await client.query(
    `SELECT 1 AS ok
       FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname = 'onboarding_activation_grant_allowed'`,
  );
  if (pre.rowCount > 0) {
    console.log(JSON.stringify({ event: "onboarding_activation_grants_already_applied" }));
    process.exit(0);
  }
  await client.query(readFileSync(path.join(root, rel), "utf8"));
  console.log(`applied ${rel}`);
  console.log(JSON.stringify({ event: "onboarding_activation_grants_apply_ok" }));
} finally {
  await client.end();
}