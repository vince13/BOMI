#!/usr/bin/env node
/** Apply 0022 fix for provision_tenant_login_membership (hosted invites). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const sqlPath = path.join(root, "database/migrations/0022_provision_membership_ambiguous_tenant_id.sql");
const client = new pg.Client({
  connectionString: adminUrl,
  ssl: adminUrl.includes("supabase") ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
try {
  await client.query(readFileSync(sqlPath, "utf8"));
  console.log(JSON.stringify({ event: "provision_membership_0022_apply_ok" }));
} finally {
  await client.end();
}