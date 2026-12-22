#!/usr/bin/env node
/**
 * Apply recruitment business settings migration 0064 + RLS policy 036.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * RECRUITMENT_SETTINGS_VERIFY_ONLY=1 — read-only postflight.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.RECRUITMENT_SETTINGS_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "recruitment_settings_migration_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0064_recruitment_business_settings.sql",
  "database/policies/036_recruitment_business_settings_rls.sql",
  "database/migrations/0065_recruitment_optional_applicant_consent.sql",
  "database/migrations/0066_recruitment_application_participants.sql",
  "database/policies/037_recruitment_application_participants_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const table = await client.query(
    `SELECT to_regclass('public.recruitment_business_settings') IS NOT NULL AS present`,
  );
  const policies = await client.query(
    `SELECT count(*)::int AS count
       FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'recruitment_business_settings'`,
  );
  const checks = {
    table_present: table.rows[0].present === true,
    policies_present: policies.rows[0].count >= 2,
  };
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks };
}

try {
  const existing = await client.query(
    `SELECT to_regclass('public.recruitment_business_settings') IS NOT NULL AS present`,
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "recruitment_settings_migration_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].present) {
    const result = await verify();
    if (result.ok) {
      console.log(JSON.stringify({ event: "recruitment_settings_migration_already_applied", ...result }));
    } else {
      console.error(
        JSON.stringify({
          event: "recruitment_settings_migration_refused",
          reason: "table present but verification failed; inspect manually",
          ...result,
        }),
      );
      process.exitCode = 2;
    }
  } else {
    await client.query("BEGIN");
    for (const file of files) {
      await client.query(readFileSync(path.join(root, file), "utf8"));
    }
    const result = await verify();
    if (!result.ok) {
      await client.query("ROLLBACK");
      console.error(JSON.stringify({ event: "recruitment_settings_migration_failed", ...result }));
      process.exitCode = 1;
    } else {
      await client.query("COMMIT");
      console.log(JSON.stringify({ event: "recruitment_settings_migration_applied", ...result }));
    }
  }
} finally {
  await client.end();
}