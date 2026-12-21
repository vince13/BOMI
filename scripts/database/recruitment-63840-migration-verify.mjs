// Disposable verification of the concatenated 63840 hosted apply and rollback.
// Uses only 127.0.0.1. Never connects to a hosted database.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = "postgresql://postgres:postgres@127.0.0.1:54329/postgres";
const dbName = "bomi_recruitment_63840";
const dbUrl = `postgresql://postgres:postgres@127.0.0.1:54329/${dbName}`;

if (!adminUrl.includes("127.0.0.1:54329")) {
  throw new Error("Refusing to verify recruitment migrations outside local Postgres.");
}

async function applyFiles(client, files) {
  for (const file of files) {
    const sql = readFileSync(path.join(root, file), "utf8");
    await client.query(sql);
    console.log("applied", file);
  }
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
try {
  await admin.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [dbName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
  await admin.query(`CREATE DATABASE ${dbName}`);
} finally {
  await admin.end();
}

const client = new pg.Client({ connectionString: dbUrl });
await client.connect();
try {
  await applyFiles(client, STOREFRONT_COMMERCE_SCHEMA_FILES);

  let refused = false;
  try {
    await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_apply.sql"), "utf8"));
  } catch (error) {
    refused = /explicit owner approval/i.test(error instanceof Error ? error.message : "");
    await client.query("ROLLBACK").catch(() => undefined);
  }
  if (!refused) {
    throw new Error("Concatenated apply ran without authorization.");
  }

  await client.query(`SELECT set_config('bomi.recruitment_apply_authorized', '63840', false)`);
  await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_apply.sql"), "utf8"));
  console.log("applied database/hosted/recruitment_63840_apply.sql");

  const checks = await client.query(`
    SELECT
      to_regclass('public.recruitment_openings') IS NOT NULL AS openings,
      to_regclass('public.recruitment_applications') IS NOT NULL AS applications,
      to_regclass('public.recruitment_application_documents') IS NOT NULL AS documents,
      to_regclass('public.recruitment_permission_grants') IS NOT NULL AS grants,
      (SELECT count(*) FROM permissions WHERE code IN ('recruitment.read','recruitment.manage','recruitment.hire')) AS permission_count,
      (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE relname = 'recruitment_applications') AS applications_rls
  `);
  const row = checks.rows[0];
  if (!row.openings || !row.applications || !row.documents || !row.grants) {
    throw new Error("Recruitment tables missing after concatenated apply.");
  }
  if (Number(row.permission_count) !== 3) {
    throw new Error("Recruitment permissions missing after concatenated apply.");
  }
  if (row.applications_rls !== true) {
    throw new Error("Recruitment application RLS is not forced.");
  }

  let grantsRefused = false;
  try {
    await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_grants.sql"), "utf8"));
  } catch (error) {
    grantsRefused = /explicit owner approval/i.test(error instanceof Error ? error.message : "");
    await client.query("ROLLBACK").catch(() => undefined);
  }
  if (!grantsRefused) {
    throw new Error("Grant SQL ran without authorization.");
  }

  await client.query(`SELECT set_config('bomi.recruitment_apply_authorized', '63840', false)`);
  let reapplyRefused = false;
  try {
    await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_apply.sql"), "utf8"));
  } catch (error) {
    reapplyRefused = /already exist/i.test(error instanceof Error ? error.message : "");
    await client.query("ROLLBACK").catch(() => undefined);
  }
  if (!reapplyRefused) {
    throw new Error("Concatenated apply was not refused on re-run.");
  }

  let rollbackRefused = false;
  try {
    await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_rollback.sql"), "utf8"));
  } catch (error) {
    rollbackRefused = /explicit owner approval/i.test(error instanceof Error ? error.message : "");
    await client.query("ROLLBACK").catch(() => undefined);
  }
  if (!rollbackRefused) {
    throw new Error("Rollback SQL ran without authorization.");
  }

  await client.query(`SELECT set_config('bomi.recruitment_rollback_authorized', '63840', false)`);
  await client.query(readFileSync(path.join(root, "database/hosted/recruitment_63840_rollback.sql"), "utf8"));
  const after = await client.query(`
    SELECT to_regclass('public.recruitment_openings') IS NOT NULL AS openings,
           to_regclass('public.workforce_members') IS NOT NULL AS workforce
  `);
  if (after.rows[0].openings) {
    throw new Error("Rollback left recruitment_openings in place.");
  }
  if (!after.rows[0].workforce) {
    throw new Error("Rollback removed workforce_members.");
  }
  console.log(JSON.stringify({
    concatenatedApply: "passed",
    unauthorizedApplyRefused: true,
    reapplyRefused: true,
    unauthorizedRollbackRefused: true,
    rollback: "passed",
    database: dbName,
  }));
} finally {
  await client.end();
}
