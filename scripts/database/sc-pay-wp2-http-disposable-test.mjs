#!/usr/bin/env node
/** Disposable Docker + Jest HTTP integration for SC-PAY WP2. */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-wp2-http";
const port = 54353;
const database = "bomi_sc_pay_wp2_http";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const WP1 = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
  "database/migrations/0040_storefront_payment_function_ownership.sql",
  "database/migrations/0041_storefront_payment_webhook_role_membership.sql",
  "database/migrations/0042_storefront_payment_intent_storefront_rls.sql",
];

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const USER_NOPERM = "c2000000-0000-4000-8000-000000000002";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

async function apply(client, files) {
  for (const file of files) {
    await client.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function seed(admin) {
  await admin.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active')`, [A]);
  await admin.query(
    `INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active'),($3,'active')`,
    [UA, UB, USER_NOPERM],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active'),($1,$4,'active')`,
    [A, UA, UB, USER_NOPERM],
  );
  await admin.query(
    `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id) VALUES ($1,$2,'Legal A','active',$3)`,
    [LEGAL_A, A, UA],
  );
  await admin.query(
    `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Business A','active',$4)`,
    [BIZ_A, A, LEGAL_A, UA],
  );
  await admin.query(
    `INSERT INTO branches (id,tenant_id,business_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Branch A','active',$4)`,
    [BRANCH_A, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_storefronts
       (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
     VALUES ($1,$2,$3,$4,'Store A','store-a-wp2','active','published','NGN','Africa/Lagos',$5)`,
    [SF_A, A, BIZ_A, BRANCH_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled) VALUES
       ($1::uuid, $2::uuid, 'catalogue', true),
       ($1::uuid, $2::uuid, 'delivery', true),
       ($1::uuid, $2::uuid, 'collection', true),
       ($1::uuid, $2::uuid, 'guest_checkout', true)
     ON CONFLICT (storefront_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled`,
    [A, SF_A],
  );
  await admin.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission WHERE permission.code LIKE 'commerce.%' AND $2 <> $3::uuid`,
    [A, UA, USER_NOPERM],
  );
  await admin.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission
      WHERE permission.code LIKE 'commerce.%' AND permission.code NOT LIKE 'commerce.payment.%' AND $2 = $3::uuid`,
    [A, USER_NOPERM, USER_NOPERM],
  );
}

async function main() {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-p",
    `127.0.0.1:${port}:5432`,
    "-e",
    `POSTGRES_DB=${database}`,
    "postgres:16-alpine",
  ]);

  let admin;
  for (let i = 0; i < 60; i += 1) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      admin = c;
      break;
    } catch {
      await c.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database not ready");

  try {
    for (const role of ["anon", "authenticated", "service_role", "bomi_app", "bomi_login"]) {
      await admin.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${role}') THEN
           CREATE ROLE ${role} NOLOGIN; END IF; END $$`,
      );
    }
    await apply(admin, STOREFRONT_COMMERCE_SCHEMA_FILES.filter((f) => !WP1.includes(f)));
    await apply(admin, WP1);
    await seed(admin);

    await admin.query("DROP ROLE IF EXISTS bomi_test_login").catch(() => undefined);
    await admin.query(
      "CREATE ROLE bomi_test_login LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS",
    );
    await admin.query("GRANT bomi_app TO bomi_test_login");
    const appUrl = url.replace("postgres:postgres@", "bomi_test_login:test@");

    const credentialKey = randomBytes(32);
    const keyB64 = credentialKey.toString("base64");
    execFileSync(
      "pnpm",
      [
        "exec",
        "jest",
        "apps/server/test/storefront-payments-http-database.spec.ts",
        "--runInBand",
        "--forceExit",
      ],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          BOMI_STOREFRONT_TEST_URL: url,
          BOMI_STOREFRONT_TEST_APP_URL: appUrl,
          DATABASE_URL: appUrl,
          DATABASE_URL_APP: appUrl,
          STOREFRONT_CREDENTIAL_KEY: keyB64,
          STOREFRONT_CREDENTIAL_KEYS: JSON.stringify({ 1: keyB64, 2: keyB64 }),
          STOREFRONT_CREDENTIAL_KEY_VERSION: "1",
          PAYMENT_WEBHOOK_MOCK_MODE: "1",
        },
      },
    );
    console.log(
      JSON.stringify({ event: "sc_pay_wp2_http_disposable", ok: true, databaseSha: createHash("sha256").update(database).digest("hex").slice(0, 12) }),
    );
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp2_http_disposable_fail", error: error.message }));
  process.exit(1);
});