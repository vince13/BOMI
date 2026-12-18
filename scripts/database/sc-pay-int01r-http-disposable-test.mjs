#!/usr/bin/env node
/** Disposable Docker + Jest HTTP for SC-PAY INT-01R residuals. */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
} from "./storefront-commerce-schema.mjs";
import { ensureDisposablePaymentPrincipals, webhookPoolUrl } from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-int01r-http";
const port = 54354;
const database = "bomi_sc_pay_int01r_http";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const WP1 = STOREFRONT_COMMERCE_SC_PAY_WP1_FILES;
const INT01 = STOREFRONT_COMMERCE_SC_PAY_INT01_FILES;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UA = "11111111-1111-4111-8111-111111111111";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const PRODUCT = "f1000000-0000-4000-8000-000000000001";
const VARIANT = "f2000000-0000-4000-8000-000000000001";
const PRICE_LIST = "f3000000-0000-4000-8000-000000000001";
const COLLECTION = "f4000000-0000-4000-8000-000000000001";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

async function apply(client, files) {
  for (const file of files) {
    await client.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function seed(admin) {
  await admin.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active')`, [A]);
  await admin.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active')`, [UA]);
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active')`,
    [A, UA],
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
     VALUES ($1,$2,$3,$4,'Store A','store-a-int01r','active','published','NGN','Africa/Lagos',$5)`,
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
    `INSERT INTO commerce_products (id,tenant_id,business_id,slug,name,product_type,status,created_by)
     VALUES ($1,$2,$3,'int01r-dish','INT01R Dish','menu_item','active',$4)`,
    [PRODUCT, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_product_variants (id,tenant_id,product_id,sku,name,status)
     VALUES ($1,$2,$3,'INT01R-1','Standard','active')`,
    [VARIANT, A, PRODUCT],
  );
  await admin.query(
    `INSERT INTO commerce_price_lists (id,tenant_id,business_id,code,name,is_default,created_by)
     VALUES ($1,$2,$3,'default','Default',true,$4)`,
    [PRICE_LIST, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_prices (tenant_id,price_list_id,variant_id,amount_minor) VALUES ($1,$2,$3,2500)`,
    [A, PRICE_LIST, VARIANT],
  );
  await admin.query(
    `INSERT INTO commerce_availability (tenant_id,variant_id,availability_status) VALUES ($1,$2,'in_stock')`,
    [A, VARIANT],
  );
  await admin.query(
    `INSERT INTO commerce_storefront_catalogue
       (tenant_id,storefront_id,product_id,price_list_id,status,published_at)
     VALUES ($1,$2,$3,$4,'published',now())`,
    [A, SF_A, PRODUCT, PRICE_LIST],
  );
  await admin.query(
    `INSERT INTO commerce_collection_points
       (id,tenant_id,storefront_id,branch_id,name,address_line,created_by)
     VALUES ($1,$2,$3,$4,'Counter','1 Test St',$5)`,
    [COLLECTION, A, SF_A, BRANCH_A, UA],
  );
  await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [A]);
  await admin.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
    [A, UA],
  );
  await admin.query("SELECT set_config('bomi.tenant_id','',false)");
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
    await apply(admin, INT01);
    await ensureDisposablePaymentPrincipals(admin, database);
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
        "apps/server/test/sc-pay-int01r-residual-http-database.spec.ts",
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
          DATABASE_URL_PAYMENT_WEBHOOK: webhookPoolUrl(url),
          STOREFRONT_CREDENTIAL_KEY: keyB64,
          STOREFRONT_CREDENTIAL_KEYS: JSON.stringify({ 1: keyB64, 2: keyB64 }),
          STOREFRONT_CREDENTIAL_KEY_VERSION: "1",
          PAYMENT_WEBHOOK_MOCK_MODE: "1",
        },
      },
    );
    console.log(
      JSON.stringify({
        event: "sc_pay_int01r_http_disposable",
        ok: true,
        databaseSha: createHash("sha256").update(database).digest("hex").slice(0, 12),
      }),
    );
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_int01r_http_disposable_fail", error: error.message }));
  process.exit(1);
});