// Read-only: classify hosted/staging Postgres migration head (IMPL-017). Requires DATABASE_ADMIN_URL.
import pg from "pg";

const { Client } = pg;
const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL required");

const client = new Client({ connectionString: url });
await client.connect();
try {
  const ver = await client.query("SELECT version()");
  const tenants = await client.query(
    `SELECT to_regclass('public.tenants') AS tenants,
            to_regclass('public.onboarding_sessions') AS onboarding_sessions`,
  );
  const row = tenants.rows[0];
  const hasTenants = Boolean(row.tenants);
  const hasOnboarding = Boolean(row.onboarding_sessions);

  let onboardingSubmit = false;
  let idx0016 = false;
  if (hasOnboarding) {
    const fn = await client.query(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'bomi' AND p.proname = 'onboarding_submit_revision'`,
    );
    onboardingSubmit = fn.rows.length > 0;
    const idx = await client.query(
      `SELECT 1 FROM pg_indexes WHERE indexname = 'workflow_permission_grants_tenant_workflow_approve_one_active'`,
    );
    idx0016 = idx.rows.length > 0;
  }

  let head;
  if (!hasTenants) {
    head = "EMPTY_OR_NO_BASELINE";
  } else if (!hasOnboarding) {
    head = "BASELINE_THROUGH_0014";
  } else if (onboardingSubmit && idx0016) {
    head = "ONBOARDING_THROUGH_0016";
  } else if (hasOnboarding && !idx0016) {
    head = "PARTIAL_ONBOARDING_DRIFT";
  } else {
    head = "UNKNOWN_DRIFT";
  }

  console.log(`migration_head=${head}`);
  console.log(`has_tenants=${hasTenants}`);
  console.log(`has_onboarding_sessions=${hasOnboarding}`);
  console.log(`has_0016_workflow_idx=${idx0016}`);
  console.log(`server_version=${ver.rows[0].version.split(",")[0]}`);

  const role = await client.query(
    `SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('postgres','bomi_app','bomi_login')`,
  );
  for (const r of role.rows) {
    console.log(
      `role ${r.rolname} super=${r.rolsuper} bypassrls=${r.rolbypassrls}`,
    );
  }

  if (head === "PARTIAL_ONBOARDING_DRIFT" || head === "UNKNOWN_DRIFT") {
    process.exitCode = 2;
  }
} finally {
  await client.end();
}