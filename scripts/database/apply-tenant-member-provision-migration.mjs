#!/usr/bin/env node
/** Apply 0020 tenant member provision function. Requires DATABASE_ADMIN_URL. */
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

const sqlPath = path.join(root, "database/migrations/0020_tenant_member_provision.sql");
const client = new pg.Client({ connectionString: adminUrl });
await client.connect();
try {
  const pre = await client.query(
    `SELECT EXISTS (
       SELECT 1 FROM pg_proc AS p
       JOIN pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'provision_tenant_login_membership'
     ) AS exists`,
  );
  if (pre.rows[0]?.exists) {
    console.log(JSON.stringify({ event: "tenant_member_provision_already_applied" }));
    process.exit(0);
  }
  await client.query(readFileSync(sqlPath, "utf8"));
  console.log(JSON.stringify({ event: "tenant_member_provision_apply_ok" }));
} finally {
  await client.end();
}