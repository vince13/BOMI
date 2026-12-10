#!/usr/bin/env node
/** Apply 0019 onboarding activation + 019 RLS. Requires DATABASE_ADMIN_URL. */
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

const files = [
  "database/migrations/0019_onboarding_activation.sql",
  "database/policies/019_onboarding_activation_rls.sql",
];

const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  const pre = await client.query(
    `SELECT to_regclass('public.onboarding_activation_outcomes') AS outcomes`,
  );
  if (pre.rows[0]?.outcomes) {
    console.log(JSON.stringify({ event: "onboarding_activation_already_applied" }));
    process.exit(0);
  }
  for (const rel of files) {
    await client.query(readFileSync(path.join(root, rel), "utf8"));
    console.log(`applied ${rel}`);
  }
  console.log(JSON.stringify({ event: "onboarding_activation_apply_ok" }));
} finally {
  await client.end();
}