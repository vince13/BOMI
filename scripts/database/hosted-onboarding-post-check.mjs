// Post-migration checks for onboarding batch (execution plan §5). DATABASE_ADMIN_URL required.
import pg from "pg";

const { Client } = pg;
const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL required");

const client = new Client({ connectionString: url });
const checks = [];
await client.connect();
try {
  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name LIKE 'onboarding_%' ORDER BY 1`,
  );
  checks.push(["onboarding_table_count", tables.rows.length]);
  const expect = [
    "onboarding_sessions",
    "onboarding_revisions",
    "onboarding_references",
    "onboarding_sources",
    "onboarding_reviews",
  ];
  for (const t of expect) {
    if (!tables.rows.some((r) => r.table_name === t)) {
      checks.push([`missing_table_${t}`, "FAIL"]);
    }
  }

  const rls = await client.query(
    `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'onboarding_%'`,
  );
  for (const r of rls.rows) {
    if (!r.relrowsecurity || !r.relforcerowsecurity) {
      checks.push([`rls_force_${r.relname}`, "FAIL"]);
    }
  }

  const pub = await client.query(
    `SELECT count(*)::int n FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND table_name LIKE 'onboarding_%' AND grantee = 'PUBLIC'`,
  );
  checks.push(["public_grants_on_onboarding", pub.rows[0].n]);

  const fn = await client.query(
    `SELECT has_function_privilege('bomi_app', 'bomi.onboarding_submit_revision(uuid,uuid,bigint)', 'EXECUTE') AS app_exec`,
  );
  checks.push(["submit_fn_bomi_app", fn.rows[0].app_exec]);
  // Hosted Supabase: has_function_privilege('PUBLIC', …) errors (role PUBLIC does not exist).
  const pubFn = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.routine_privileges
     WHERE specific_schema = 'bomi' AND routine_name = 'onboarding_submit_revision'
       AND grantee = 'PUBLIC' AND privilege_type = 'EXECUTE'`,
  );
  checks.push(["submit_fn_public_exec_grants", pubFn.rows[0].n]);

  let exitCode = 0;
  for (const [k, v] of checks) {
    const line = `${k}=${v}`;
    console.log(line);
    if (String(v).includes("FAIL") || (k === "onboarding_table_count" && v !== 5)) {
      exitCode = 1;
    }
    if (k === "public_grants_on_onboarding" && v !== 0) exitCode = 1;
    if (k === "submit_fn_public_exec_grants" && v !== 0) exitCode = 1;
    if (k === "submit_fn_bomi_app" && v !== true) exitCode = 1;
  }
  process.exit(exitCode);
} finally {
  await client.end();
}