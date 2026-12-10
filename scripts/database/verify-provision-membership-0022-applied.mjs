#!/usr/bin/env node
/** True when provision_tenant_login_membership body uses v_tenant_id (0022 fix). */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();
try {
  const res = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'provision_tenant_login_membership'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const def = res.rows[0]?.def ?? "";
  const ok = def.includes("v_tenant_id") && !def.includes("VALUES (gen_random_uuid(), tenant_id,");
  console.log(
    JSON.stringify({
      event: ok ? "mig_0022_verify_ok" : "mig_0022_verify_fail",
      ok,
      hint: ok ? undefined : "pnpm db:apply-provision-0022",
    }),
  );
  process.exit(ok ? 0 : 1);
} finally {
  await client.end();
}