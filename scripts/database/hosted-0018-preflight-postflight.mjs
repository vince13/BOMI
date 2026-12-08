#!/usr/bin/env node
/** Pre/post-flight checks for bomi.authorised_tenant_labels on hosted pooler. No secrets logged. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  env[t.slice(0, i)] = v;
}

const adminUrl = env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) throw new Error("DATABASE_ADMIN_URL missing in .env.local");
const ssl =
  process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? { rejectUnauthorized: false } : undefined;
const client = new Client({ connectionString: adminUrl, ssl });
await client.connect();

const mode = process.argv[2] ?? "preflight";
if (mode === "preflight") {
  const fn = await client.query(
    `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels'`,
  );
  console.log(JSON.stringify({ ok: true, mode, function_rows: fn.rowCount, rows: fn.rows }));
} else if (mode === "apply") {
  const sql = readFileSync(
    path.join(root, "scripts/database/proposed/0018_authorised_tenant_labels.sql"),
    "utf8",
  );
  await client.query(sql);
  console.log(JSON.stringify({ ok: true, mode: "apply", applied: true }));
} else if (mode === "postflight") {
  const meta = await client.query(
    `SELECT p.proname, pg_get_userbyid(p.proowner) AS function_owner,
            p.prosecdef AS security_definer, p.provolatile AS volatility
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels'`,
  );
  const priv = await client.query(
    `SELECT has_function_privilege('bomi_app', 'bomi.authorised_tenant_labels(uuid)', 'EXECUTE') AS bomi_app_execute`,
  );
  const acl = await client.query(
    `SELECT p.proname, proacl::text AS proacl
     FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels'`,
  );
  console.log(
    JSON.stringify({
      ok: true,
      mode: "postflight",
      meta: meta.rows[0] ?? null,
      privileges: priv.rows[0] ?? null,
      proacl: acl.rows[0]?.proacl ?? null,
    }),
  );
} else {
  throw new Error("usage: preflight | apply | postflight");
}
await client.end();