#!/usr/bin/env node
/**
 * Apply P10-C4 reviewed SQL only (0017 migration + 017 RLS). Does not run automatically.
 * Requires DATABASE_ADMIN_URL (migration-privileged role). Run after baseline 0001–0016
 * and after any hosted function patches (e.g. 0018 authorised_tenant_labels).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const files = [
  "database/migrations/0017_construction_c4.sql",
  "database/policies/017_construction_c4_rls.sql",
];

const client = new Client({ connectionString: adminUrl });
await client.connect();
try {
  const pre = await client.query(
    `SELECT to_regclass('public.construction_boq_versions') AS boq,
            EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
                    WHERE n.nspname='bomi' AND p.proname='authorised_tenant_labels') AS labels_fn`,
  );
  if (pre.rows[0]?.boq) {
    console.error(JSON.stringify({ event: "construction_c4_already_applied", pre: pre.rows[0] }));
    process.exit(3);
  }
  for (const rel of files) {
    const sql = readFileSync(path.join(root, rel), "utf8");
    await client.query(sql);
    console.log(`applied ${rel}`);
  }
  const post = await client.query(
    `SELECT code FROM permissions WHERE code IN ('construction.manage_boq','construction.manage_budget') ORDER BY code`,
  );
  console.log(JSON.stringify({ event: "construction_c4_apply_ok", permissions: post.rows }));
} finally {
  await client.end();
}