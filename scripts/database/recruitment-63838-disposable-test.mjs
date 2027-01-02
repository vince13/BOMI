// Local disposable recruitment verification for mandate 63838.
// Applies schema only to 127.0.0.1. Never uses a hosted database URL.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = "postgresql://postgres:postgres@127.0.0.1:54329/bomi";
const appUrl = "postgresql://bomi_recruitment_login:test@127.0.0.1:54329/bomi";
const credentialKey = Buffer.alloc(32, 9).toString("base64");

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const SUBJECT_A = "44444444-4444-4444-8444-444444444444";
const SUBJECT_B = "55555555-5555-4555-8555-555555555555";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const LEGAL_B = "b1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const BIZ_B = "b2000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const BRANCH_B = "b3000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const SF_B = "b5000000-0000-4000-8000-000000000001";

if (!adminUrl.includes("127.0.0.1:54329")) {
  throw new Error("Refusing to run recruitment disposable tests outside local Postgres.");
}

async function applyFiles(client, files) {
  for (const file of files) {
    const sql = readFileSync(path.join(root, file), "utf8");
    try {
      await client.query(sql);
      console.log("applied", file);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/already exists|duplicate key/i.test(message)) {
        console.log("skipped existing", file);
        continue;
      }
      throw new Error(`${file}: ${message}`);
    }
  }
}

async function recruitmentReady(client) {
  const result = await client.query(
    "SELECT to_regclass('public.recruitment_openings') IS NOT NULL AS ready",
  );
  return result.rows[0]?.ready === true;
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
try {
  if (!(await recruitmentReady(admin))) {
    await applyFiles(admin, [
      ...STOREFRONT_COMMERCE_SCHEMA_FILES,
      "database/migrations/0058_recruitment.sql",
      "database/functions/009_recruitment.sql",
      "database/policies/034_recruitment_rls.sql",
      "database/migrations/0059_recruitment_vacancy_management.sql",
      "database/policies/035_recruitment_opening_events_rls.sql",
      "database/migrations/0060_recruitment_consent_and_test_intake.sql",
      "database/migrations/0064_recruitment_business_settings.sql",
      "database/policies/036_recruitment_business_settings_rls.sql",
      "database/migrations/0065_recruitment_optional_applicant_consent.sql",
      "database/migrations/0066_recruitment_application_participants.sql",
      "database/policies/037_recruitment_application_participants_rls.sql",
      "database/migrations/0067_recruitment_application_archive.sql",
      "database/migrations/0092_multi_business_operating_context.sql",
      "database/migrations/0093_multi_business_scope_and_provisioning.sql",
      "database/migrations/0095_ci_03_module_activation_authorization.sql",
      "database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql",
    ]);
  } else {
    await applyFiles(admin, [
      "database/functions/009_recruitment.sql",
      "database/policies/034_recruitment_rls.sql",
      "database/migrations/0059_recruitment_vacancy_management.sql",
      "database/policies/035_recruitment_opening_events_rls.sql",
      "database/migrations/0060_recruitment_consent_and_test_intake.sql",
      "database/migrations/0064_recruitment_business_settings.sql",
      "database/policies/036_recruitment_business_settings_rls.sql",
      "database/migrations/0065_recruitment_optional_applicant_consent.sql",
      "database/migrations/0066_recruitment_application_participants.sql",
      "database/policies/037_recruitment_application_participants_rls.sql",
      "database/migrations/0067_recruitment_application_archive.sql",
      "database/migrations/0092_multi_business_operating_context.sql",
      "database/migrations/0093_multi_business_scope_and_provisioning.sql",
      "database/migrations/0095_ci_03_module_activation_authorization.sql",
      "database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql",
    ]);
  }

  await admin.query(`
    DO $body$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_recruitment_login') THEN
        CREATE ROLE bomi_recruitment_login LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
      END IF;
    END
    $body$;
  `);
  await admin.query("GRANT bomi_app TO bomi_recruitment_login");
  await admin.query("GRANT CONNECT ON DATABASE bomi TO bomi_recruitment_login");

  await admin.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active'),($2,'Tenant B','active')
     ON CONFLICT (id) DO NOTHING`,
    [A, B],
  );
  await admin.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status)
     VALUES ($1,$2,'active'),($3,$4,'active')
     ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id`,
    [UA, SUBJECT_A, UB, SUBJECT_B],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status)
     VALUES ($1,$3,'active'),($2,$4,'active')
     ON CONFLICT (tenant_id, user_account_id) DO NOTHING`,
    [A, B, UA, UB],
  );
  await admin.query(
    `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id) VALUES
       ($1,$3,'Legal A','active',$5),($2,$4,'Legal B','active',$6)
     ON CONFLICT (id) DO NOTHING`,
    [LEGAL_A, LEGAL_B, A, B, UA, UB],
  );
  await admin.query(
    `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES
       ($1,$3,$5,'Business A','active',$7),($2,$4,$6,'Business B','active',$8)
     ON CONFLICT (id) DO NOTHING`,
    [BIZ_A, BIZ_B, A, B, LEGAL_A, LEGAL_B, UA, UB],
  );
  await admin.query(
    `INSERT INTO branches (id,tenant_id,business_id,name,status,owner_user_account_id)
     VALUES ($1,$2,$3,'Branch A','active',$4),($5,$6,$7,'Branch B','active',$8)
     ON CONFLICT (id) DO NOTHING`,
    [BRANCH_A, A, BIZ_A, UA, BRANCH_B, B, BIZ_B, UB],
  );
  await admin.query(
    `INSERT INTO commerce_storefronts
       (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
     VALUES
       ($1,$3,$5,$7,'Store A','store-a','active','published','NGN','Africa/Lagos',$9),
       ($2,$4,$6,$8,'Store B','store-b','active','published','NGN','Africa/Lagos',$10)
     ON CONFLICT (id) DO NOTHING`,
    [SF_A, SF_B, A, B, BIZ_A, BIZ_B, BRANCH_A, BRANCH_B, UA, UB],
  );

  for (const [tenant, user, business] of [
    [A, UA, BIZ_A],
    [B, UB, BIZ_B],
  ]) {
    await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [tenant]);
    await admin.query(
      `INSERT INTO recruitment_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1::uuid, $2::uuid, permission.id, 'business', $3::uuid, 'active', $2::uuid
         FROM permissions AS permission
        WHERE permission.code IN ('recruitment.read', 'recruitment.manage', 'recruitment.hire')
          AND NOT EXISTS (
            SELECT 1 FROM recruitment_permission_grants AS existing
             WHERE existing.tenant_id = $1::uuid
               AND existing.actor_user_account_id = $2::uuid
               AND existing.permission_id = permission.id
               AND existing.scope_id = $3::uuid
               AND existing.status = 'active'
          )`,
      [tenant, user, business],
    );
  }

  await admin.query(
    `INSERT INTO recruitment_openings (
       tenant_id, business_id, storefront_id, slug, title, department_label, summary, status, scope_type, scope_id
     ) VALUES
       ($1,$2,$3,'fixture-published','Fixture published','Operations','Published disposable opening.','published','business',$2),
       ($1,$2,$3,'fixture-draft','Fixture draft','Operations','Draft disposable opening.','draft','business',$2),
       ($1,$2,$3,'fixture-closed','Fixture closed','Operations','Closed disposable opening.','closed','business',$2)
     ON CONFLICT (tenant_id, business_id, slug) DO UPDATE SET status = EXCLUDED.status`,
    [A, BIZ_A, SF_A],
  );
} finally {
  await admin.end();
}

const jest = spawnSync(
  "pnpm",
  ["exec", "jest", "--runInBand", "--forceExit", "apps/server/test/recruitment-http-database.spec.ts"],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      BOMI_RECRUITMENT_DISPOSABLE: "1",
      DATABASE_ADMIN_URL: adminUrl,
      DATABASE_URL: appUrl,
      DATABASE_URL_APP: appUrl,
      STOREFRONT_CREDENTIAL_KEY: credentialKey,
      STOREFRONT_CREDENTIAL_KEY_VERSION: "1",
      BOMI_RECRUITMENT_PUBLIC_INGRESS: "1",
    },
  },
);
process.exit(jest.status ?? 1);
