// Read-only preflight catalogue checks (IMPL-017 preflight §2.2).
import pg from "pg";

const { Client } = pg;
const url = process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL or DATABASE_URL required");

const client = new Client({ connectionString: url });
await client.connect();
try {
  const checks = [];

  const onb = await client.query(
    `SELECT count(*)::int n FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name LIKE 'onboarding_%'`,
  );
  checks.push(["onboarding_tables", onb.rows[0].n]);

  const chk = await client.query(
    `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
     WHERE conname = 'workflow_permission_grants_scope_type_check'`,
  );
  checks.push(["workflow_check", chk.rows[0]?.def ?? "MISSING"]);

  const nullable = await client.query(
    `SELECT is_nullable FROM information_schema.columns
     WHERE table_name = 'workflow_permission_grants' AND column_name = 'scope_id'`,
  );
  checks.push(["scope_id_nullable", nullable.rows[0]?.is_nullable ?? "MISSING"]);

  const idx = await client.query(
    `SELECT indexname FROM pg_indexes
     WHERE indexname IN (
       'workflow_permission_grants_tenant_workflow_approve_one_active',
       'onboarding_reviews_one_decision_per_revision_reviewer'
     )`,
  );
  checks.push(["indexes_0016", idx.rows.map((r) => r.indexname).join(",") || "none"]);

  const fns = await client.query(
    `SELECT p.proname FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'onboarding_submit_revision'`,
  );
  checks.push(["onboarding_submit_revision", fns.rows.length ? "present" : "absent"]);

  const ver = await client.query("SELECT version()");
  checks.push(["version", ver.rows[0].version.split(" ")[1]]);

  const rls = await client.query(
    `SELECT c.relrowsecurity, c.relforcerowsecurity FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'workflow_permission_grants'`,
  );
  checks.push([
    "workflow_permission_grants_rls",
    rls.rows[0]
      ? `rls=${rls.rows[0].relrowsecurity} force=${rls.rows[0].relforcerowsecurity}`
      : "MISSING",
  ]);

  for (const [k, v] of checks) console.log(`${k}=${typeof v === "string" ? v : JSON.stringify(v)}`);
} finally {
  await client.end();
}