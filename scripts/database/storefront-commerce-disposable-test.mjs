// Workstream G SC-FND disposable verification.
// Creates a local Postgres container, applies the reviewed schema, and proves the
// schema/RLS/credential/quote/order boundaries. It never touches a hosted database.
import { execFileSync, spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-storefront-commerce-test";
const port = 54348;
const database = "bomi_storefront_commerce";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;
const credentialKey = Buffer.alloc(32, 9);
const credentialKeyV2 = Buffer.alloc(32, 11);

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const LEGAL_B = "b1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const BIZ_B = "b2000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const LOCATION_A = "a4000000-0000-4000-8000-000000000001";
const SF_A1 = "a5000000-0000-4000-8000-000000000001";
const SF_A2 = "a5000000-0000-4000-8000-000000000002";
const SF_B1 = "b5000000-0000-4000-8000-000000000001";
const CATEGORY = "a6000000-0000-4000-8000-000000000001";
const PRODUCT_A1 = "a7000000-0000-4000-8000-000000000001";
const PRODUCT_A2 = "a7000000-0000-4000-8000-000000000002";
const VARIANT_A1 = "a8000000-0000-4000-8000-000000000001";
const VARIANT_A2 = "a8000000-0000-4000-8000-000000000002";
const PRICE_LIST = "a9000000-0000-4000-8000-000000000001";
const MEDIA_PUBLIC = "aa000000-0000-4000-8000-000000000001";
const MEDIA_PENDING = "aa000000-0000-4000-8000-000000000002";
const MEDIA_PRIVATE = "aa000000-0000-4000-8000-000000000003";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const ZONE_A1 = "ae000000-0000-4000-8000-000000000001";
const ZONE_A2 = "ae000000-0000-4000-8000-000000000002";
const COLLECTION_A1 = "af000000-0000-4000-8000-000000000001";
const POLICY_PRIVACY = "ba000000-0000-4000-8000-000000000001";
const POLICY_MARKETING = "ba000000-0000-4000-8000-000000000002";
const CREDENTIAL_A1 = "bb000000-0000-4000-8000-000000000001";
const CREDENTIAL_SECRET = "test-signing-secret-value-0123456789";

const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const docker = (args, options = {}) =>
  execFileSync("docker", args, { stdio: options.stdio ?? "ignore", ...options });

function encrypt(secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", credentialKey, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function decrypt(row) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    credentialKey,
    Buffer.from(row.signing_iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(row.signing_tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(row.signing_ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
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
    "-e",
    "POSTGRES_USER=postgres",
    "-e",
    `POSTGRES_DB=${database}`,
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);

  let admin;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const candidate = new pg.Client({ connectionString: url });
    try {
      await candidate.connect();
      await candidate.query("SELECT 1");
      admin = candidate;
      break;
    } catch {
      await candidate.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database did not become ready");

  try {
    // Disposable stand-ins for common hosted application roles, created before the
    // schema so migration 0035 can be checked against their actual catalog ACLs.
    for (const role of ["anon", "authenticated", "service_role"]) {
      await admin.query(
        `DO $role$ BEGIN
           IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
             CREATE ROLE ${role} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
           END IF;
         END $role$`,
      );
    }
    for (const file of STOREFRONT_COMMERCE_SCHEMA_FILES) {
      await admin.query(readFileSync(path.join(root, file), "utf8"));
    }
    record(true, "fresh schema apply", `${STOREFRONT_COMMERCE_SCHEMA_FILES.length} files`);
    await verifyUpgradePath(admin);

    // Owner-created maintenance login (not created by migration), used only through
    // SET LOCAL ROLE bomi_media_maintenance in the disposable assertions below.
    await admin.query("DROP ROLE IF EXISTS bomi_hardening_maintenance_login");
    await admin.query(
      "CREATE ROLE bomi_hardening_maintenance_login LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS",
    );
    await admin.query(
      "GRANT bomi_media_maintenance TO bomi_hardening_maintenance_login",
    );

    await seed(admin);
    await verifyMaintenanceHardeningState(admin, url, "fresh migration");
    await verifySchema(admin);
    await verifyCredentials(admin);
    await verifyTenantAndStorefrontIsolation(admin);
    await verifyCatalogueAndMedia(admin);
    await verifyMediaQuarantineCleanup(admin);
    await verifyMigrationAclReconciliation(admin);
    await verifyMaintenanceHardeningState(admin, url, "fresh migration rerun");
    await verifyMigrationAdminOwnershipTransfer(admin);
    await verifyDelivery(admin);
    await verifyPermissionEnforcement(admin);
    await verifyQuotesOrdersAndConsent(admin);
    await verifyRateLimitsAndNonces(admin);

    await admin.query("DROP ROLE IF EXISTS bomi_test_login").catch(() => {});
    await admin.query(
      "CREATE ROLE bomi_test_login LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS",
    );
    await admin.query("GRANT bomi_app TO bomi_test_login");
    const appUrl = url.replace("postgres:postgres@", "bomi_test_login:test@");
    const jest = spawnSync(
      "pnpm",
      [
        "exec",
        "jest",
        "--runInBand",
        "--forceExit",
        "apps/server/src/modules/commerce/application/commerce.integration.spec.ts",
        "apps/server/src/infrastructure/storefront/storefront-http.integration.spec.ts",
        "apps/server/test/storefront-acceptance-http-database.spec.ts",
        "apps/server/test/storefront-orders-http-database.spec.ts",
      ],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          BOMI_STOREFRONT_TEST_URL: url,
          BOMI_STOREFRONT_TEST_APP_URL: appUrl,
          STOREFRONT_CREDENTIAL_KEY: credentialKey.toString("base64"),
          STOREFRONT_CREDENTIAL_KEYS: JSON.stringify({
            1: credentialKey.toString("base64"),
            2: credentialKeyV2.toString("base64"),
          }),
          STOREFRONT_CREDENTIAL_KEY_VERSION: "2",
        },
      },
    );
    record(jest.status === 0, "application quote/order integration suite");
  } finally {
    await admin.end().catch(() => {});
    if (process.env.BOMI_KEEP_CONTAINER !== "1") {
      try {
        docker(["rm", "-f", container]);
      } catch {
        /* noop */
      }
    }
  }

  for (const [status, name] of results) {
    console.log(`${status} ${name}`);
  }
  const failed = results.filter(([status]) => status === "FAIL");
  console.log(
    JSON.stringify({
      total: results.length,
      passed: results.length - failed.length,
      failed: failed.length,
    }),
  );
  if (failed.length > 0) process.exitCode = 1;
}

async function seed(admin) {
  await admin.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active'),($2,'Tenant B','active')`,
    [A, B],
  );
  await admin.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')`, [
    UA,
    UB,
  ]);
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$3,'active'),($2,$4,'active')`,
    [A, B, UA, UB],
  );
  await admin.query(
    `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id) VALUES
       ($1,$3,'Legal A','active',$5),($2,$4,'Legal B','active',$6)`,
    [LEGAL_A, LEGAL_B, A, B, UA, UB],
  );
  await admin.query(
    `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES
       ($1,$3,$5,'Business A','active',$7),($2,$4,$6,'Business B','active',$8)`,
    [BIZ_A, BIZ_B, A, B, LEGAL_A, LEGAL_B, UA, UB],
  );
  await admin.query(
    `INSERT INTO branches (id,tenant_id,business_id,name,status,owner_user_account_id)
     VALUES ($1,$2,$3,'Branch A','active',$4)`,
    [BRANCH_A, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO locations (id,tenant_id,branch_id,name,status,owner_user_account_id)
     VALUES ($1,$2,$3,'Location A','active',$4)`,
    [LOCATION_A, A, BRANCH_A, UA],
  );

  await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [A]);
  await admin.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
    [A, UA],
  );
  await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [B]);
  await admin.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
    [B, UB],
  );
  await admin.query("SELECT set_config('bomi.tenant_id','',false)");

  await admin.query(
    `INSERT INTO commerce_storefronts
       (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
     VALUES
       ($1,$3,$5,$7,'Store A One','store-a-one','active','published','NGN','Africa/Lagos',$9),
       ($2,$3,$5,$7,'Store A Two','store-a-two','active','published','NGN','Africa/Lagos',$9),
       ($4,$6,$8,NULL,'Store B One','store-b-one','active','published','NGN','Africa/Lagos',$10)`,
    [SF_A1, SF_A2, A, SF_B1, BIZ_A, B, BRANCH_A, BIZ_B, UA, UB],
  );
  await admin.query(
    `INSERT INTO commerce_storefront_capabilities (tenant_id,storefront_id,capability,enabled) VALUES
       ($1,$2,'catalogue',true),($1,$2,'guest_checkout',true),($1,$2,'delivery',true),($1,$2,'collection',true),
       ($1,$3,'catalogue',true),($1,$3,'guest_checkout',true),($1,$3,'delivery',true),($1,$3,'collection',true),
       ($4,$5,'catalogue',true),($4,$5,'guest_checkout',true),($4,$5,'delivery',true)`,
    [A, SF_A1, SF_A2, B, SF_B1],
  );

  await admin.query(
    `INSERT INTO commerce_categories (id,tenant_id,business_id,slug,name,created_by)
     VALUES ($1,$2,$3,'food','Food',$4)`,
    [CATEGORY, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_products
       (id,tenant_id,business_id,category_id,slug,name,product_type,status,created_by)
     VALUES
       ($1,$3,$4,$5,'jollof-one','Jollof One','menu_item','active',$6),
       ($2,$3,$4,$5,'jollof-two','Jollof Two','menu_item','active',$6)`,
    [PRODUCT_A1, PRODUCT_A2, A, BIZ_A, CATEGORY, UA],
  );
  await admin.query(
    `INSERT INTO commerce_product_variants (id,tenant_id,product_id,sku,name)
     VALUES ($1,$3,$4,'JOL-1','Plate'),($2,$3,$5,'JOL-2','Plate')`,
    [VARIANT_A1, VARIANT_A2, A, PRODUCT_A1, PRODUCT_A2],
  );
  await admin.query(
    `INSERT INTO commerce_price_lists (id,tenant_id,business_id,code,name,is_default,created_by)
     VALUES ($1,$2,$3,'default','Default',true,$4)`,
    [PRICE_LIST, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_prices (tenant_id,price_list_id,variant_id,amount_minor) VALUES
       ($1,$2,$3,250000),($1,$2,$4,300000)`,
    [A, PRICE_LIST, VARIANT_A1, VARIANT_A2],
  );
  await admin.query(
    `INSERT INTO commerce_availability (tenant_id,variant_id,availability_status)
     VALUES ($1,$2,'in_stock'),($1,$3,'out_of_stock')`,
    [A, VARIANT_A1, VARIANT_A2],
  );
  await admin.query(
    `INSERT INTO commerce_storefront_catalogue
       (tenant_id,storefront_id,product_id,price_list_id,status,published_at)
     VALUES ($1,$2,$4,$6,'published',now()),($1,$3,$5,$6,'published',now())`,
    [A, SF_A1, SF_A2, PRODUCT_A1, PRODUCT_A2, PRICE_LIST],
  );

  await admin.query(
    `INSERT INTO commerce_media
       (id,tenant_id,business_id,bucket,object_key,public_path,content_type,visibility,status,created_by)
     VALUES
       ($1,$4,$5,'bomi-public','products/one.jpg','products/one.jpg','image/jpeg','public','approved',$6),
       ($2,$4,$5,'bomi-public','products/two.jpg','products/two.jpg','image/jpeg','public','pending',$6),
       ($3,$4,$5,'bomi-public','products/three.jpg','products/three.jpg','image/jpeg','private','approved',$6)`,
    [MEDIA_PUBLIC, MEDIA_PENDING, MEDIA_PRIVATE, A, BIZ_A, UA],
  );
  await admin.query(
    `INSERT INTO commerce_product_media (tenant_id,product_id,media_id,position) VALUES
       ($1,$2,$3,0),($1,$2,$4,1),($1,$2,$5,2)`,
    [A, PRODUCT_A1, MEDIA_PUBLIC, MEDIA_PENDING, MEDIA_PRIVATE],
  );

  await admin.query(
    `INSERT INTO geo_states (id,country_code,code,name) VALUES ($1,'NG','EB','Ebonyi (synthetic)')`,
    [STATE],
  );
  await admin.query(
    `INSERT INTO geo_lgas (id,state_id,code,name) VALUES ($1,$2,'EB-01','Synthetic LGA')`,
    [LGA, STATE],
  );
  await admin.query(
    `INSERT INTO geo_localities (id,lga_id,level,name) VALUES ($1,$2,'town','Synthetic Town')`,
    [LOCALITY, LGA],
  );
  await admin.query(
    `INSERT INTO commerce_delivery_zones
       (id,tenant_id,storefront_id,branch_id,name,status,currency_code,delivery_enabled,collection_enabled,
        delivery_fee_minor,minimum_order_minor,free_delivery_threshold_minor,lead_time_minutes,created_by)
     VALUES
       ($1,$2,$3,$4,'Zone A One','active','NGN',true,true,50000,100000,500000,30,$5),
       ($6,$2,$7,$4,'Zone A Two','active','NGN',true,false,40000,0,NULL,0,$5)`,
    [ZONE_A1, A, SF_A1, BRANCH_A, UA, ZONE_A2, SF_A2],
  );
  await admin.query(
    `INSERT INTO commerce_delivery_zone_areas (tenant_id,zone_id,country_code,coverage_level,state_id,lga_id,locality_id)
     VALUES ($1,$2,'NG','locality',$3,$4,$5),($1,$6,'NG','state',$3,NULL,NULL)`,
    [A, ZONE_A1, STATE, LGA, LOCALITY, ZONE_A2],
  );
  await admin.query(
    `INSERT INTO commerce_delivery_slots (tenant_id,zone_id,day_of_week,start_time,end_time,cutoff_minutes,capacity)
     VALUES ($1,$2,1,'09:00','12:00',30,2)`,
    [A, ZONE_A1],
  );
  await admin.query(
    `INSERT INTO commerce_collection_points
       (id,tenant_id,storefront_id,branch_id,name,address_line,created_by)
     VALUES ($1,$2,$3,$4,'Pickup A','1 Synthetic Road',$5)`,
    [COLLECTION_A1, A, SF_A1, BRANCH_A, UA],
  );

  await admin.query(
    `INSERT INTO commerce_policy_versions
       (id,tenant_id,business_id,policy_type,version,effective_at,status,content_hash,document_url,created_by)
     VALUES
       ($1,$3,$4,'privacy','1.0',now()-interval '1 day','active','privacy-hash-1','https://example.test/privacy',$5),
       ($2,$3,$4,'marketing','1.0',now()-interval '1 day','active','marketing-hash-1','https://example.test/marketing',$5)`,
    [POLICY_PRIVACY, POLICY_MARKETING, A, BIZ_A, UA],
  );

  const encrypted = encrypt(CREDENTIAL_SECRET);
  await admin.query(
    `INSERT INTO commerce_storefront_credentials
       (id,tenant_id,storefront_id,name,key_prefix,secret_hash,signing_ciphertext,signing_iv,signing_tag,created_by)
     VALUES ($1,$2,$3,'integration-key','sf_00000000000000aa',$4,$5,$6,$7,$8)`,
    [
      CREDENTIAL_A1,
      A,
      SF_A1,
      sha256(CREDENTIAL_SECRET),
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.tag,
      UA,
    ],
  );
  record(true, "fixtures seeded", "2 tenants, 3 storefronts, catalogue, delivery, policies");
}

async function verifyUpgradePath(admin) {
  const upgradeDatabase = "bomi_storefront_upgrade";
  const upgradeUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${upgradeDatabase}`;
  await admin.query(`DROP DATABASE IF EXISTS ${upgradeDatabase}`);
  await admin.query(`CREATE DATABASE ${upgradeDatabase}`);
  const upgrade = new pg.Client({ connectionString: upgradeUrl });
  await upgrade.connect();
  try {
    const newIndex = STOREFRONT_COMMERCE_SCHEMA_FILES.findIndex((file) =>
      file.includes("0030_storefront_commerce_foundation"),
    );
    if (newIndex < 1) throw new Error("upgrade split point not found");
    for (const file of STOREFRONT_COMMERCE_SCHEMA_FILES.slice(0, newIndex)) {
      await upgrade.query(readFileSync(path.join(root, file), "utf8"));
    }
    await upgrade.query(
      `INSERT INTO tenants (id, legal_name, status)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Existing Tenant','active')`,
    );
    await upgrade.query(
      `INSERT INTO user_accounts (id,status)
       VALUES ('33333333-3333-4333-8333-333333333333','active')`,
    );
    await upgrade.query(
      `INSERT INTO tenant_memberships (tenant_id,user_account_id,status)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','33333333-3333-4333-8333-333333333333','active')`,
    );
    await upgrade.query(
      `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id)
       VALUES ('c1000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc','Existing Legal','active','33333333-3333-4333-8333-333333333333')`,
    );
    await upgrade.query(
      `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id)
       VALUES ('c2000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc','c1000000-0000-4000-8000-000000000001','Existing Business','active','33333333-3333-4333-8333-333333333333')`,
    );
    for (const file of STOREFRONT_COMMERCE_SCHEMA_FILES.slice(newIndex)) {
      await upgrade.query(readFileSync(path.join(root, file), "utf8"));
    }
    const preserved = await upgrade.query(
      `SELECT
         (SELECT count(*)::int FROM tenants WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc') AS tenants,
         (SELECT count(*)::int FROM businesses WHERE id='c2000000-0000-4000-8000-000000000001') AS businesses,
         (SELECT count(*)::int FROM commerce_storefronts) AS storefronts,
         (SELECT count(*)::int FROM permissions WHERE code LIKE 'commerce.%') AS permissions`,
    );
    const row = preserved.rows[0];
    record(
      row.tenants === 1 && row.businesses === 1 && row.storefronts === 0 && row.permissions === 10,
      "existing 0029 database upgrades additively to 0030",
    );
  } finally {
    await upgrade.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${upgradeDatabase}`).catch(() => {});
  }
}

async function asOperator(client, tenant, user) {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenant]);
  await client.query("SELECT set_config('bomi.user_account_id',$1,true)", [user]);
}

async function asPublic(client, tenant, storefront) {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenant]);
  await client.query("SELECT set_config('bomi.storefront_id',$1,true)", [storefront]);
}

async function finish(client, commit = true) {
  await client.query(commit ? "COMMIT" : "ROLLBACK").catch(() => {});
}

async function scalar(client, sql, params = []) {
  const result = await client.query(sql, params);
  return result.rows[0];
}

async function rejects(client, fn) {
  try {
    await fn();
    return false;
  } catch {
    return true;
  }
}

async function verifySchema(admin) {
  const tables = await admin.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
      WHERE relkind = 'r'
        AND (relname LIKE 'commerce%' OR relname LIKE 'geo\\_%')
      ORDER BY relname`,
  );
  const missingRls = tables.rows.filter((row) => !row.relrowsecurity || !row.relforcerowsecurity);
  record(
    missingRls.length === 0,
    "RLS enabled and forced on commerce/geography tables",
    `${tables.rows.length} tables`,
  );
  const permissions = await scalar(
    admin,
    "SELECT count(*)::int AS count FROM permissions WHERE code LIKE 'commerce.%'",
  );
  record(
    permissions.count === 10,
    "ten commerce permissions registered",
    String(permissions.count),
  );
  const noDelete = await scalar(
    admin,
    "SELECT has_table_privilege('bomi_app','commerce_orders','DELETE') AS allowed",
  );
  record(noDelete.allowed === false, "bomi_app has no DELETE on commerce orders");
  const noNonceGrant = await scalar(
    admin,
    "SELECT has_table_privilege('bomi_app','commerce_storefront_request_nonces','SELECT') AS allowed",
  );
  record(noNonceGrant.allowed === false, "nonce table is function-only");
  const nigeria = await scalar(
    admin,
    "SELECT count(*)::int AS count FROM geo_countries WHERE code='NG'",
  );
  record(nigeria.count === 1, "Nigeria reference row seeded; no fabricated states");
  const fabricatedStates = await scalar(admin, "SELECT count(*)::int AS count FROM geo_states");
  record(fabricatedStates.count === 1, "only synthetic test geography exists", "test fixture");
  const scOrdSchema = await scalar(
    admin,
    `SELECT
       EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema='public' AND table_name='commerce_orders'
                  AND column_name='assigned_user_account_id') AS assignment_column,
       to_regprocedure('bomi.commerce_order_operators(uuid)') IS NOT NULL AS operators_fn,
       to_regprocedure('bomi.commerce_variant_committed_quantity(uuid)') IS NOT NULL AS committed_fn,
       to_regclass('public.geo_sources') IS NOT NULL AS geography_sources_table,
       EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema='public' AND table_name='geo_localities'
                  AND column_name='source_record_id') AS geography_provenance_columns`,
  );
  record(
    scOrdSchema.assignment_column && scOrdSchema.operators_fn && scOrdSchema.committed_fn,
    "SC-ORD order operations schema present",
  );
  record(
    scOrdSchema.geography_sources_table && scOrdSchema.geography_provenance_columns,
    "geography source/licence provenance schema present",
  );
}

async function verifyCredentials(_admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await asPublic(app, A, SF_A1);
    const row = await scalar(
      app,
      "SELECT * FROM bomi.storefront_credential_lookup('sf_00000000000000aa')",
    );
    record(Boolean(row), "storefront credential lookup by key prefix");
    record(row.status === "active", "credential starts active");
    const decrypted = decrypt({
      signing_ciphertext: row.signing_ciphertext,
      signing_iv: row.signing_iv,
      signing_tag: row.signing_tag,
    });
    record(decrypted === CREDENTIAL_SECRET, "signing secret decrypts to the issued value");
    record(sha256(decrypted) === row.secret_hash, "stored secret hash matches the signing secret");
    const visible = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_storefront_credentials",
    );
    record(visible.count === 0, "public storefront session cannot read credential metadata");
    await finish(app, false);

    await asOperator(app, A, UA);
    const operatorVisible = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_storefront_credentials",
    );
    record(operatorVisible.count === 1, "storefront writer can list its credential metadata");
    await app.query(
      `UPDATE commerce_storefront_credentials
          SET status='revoked', revoked_at=now(), revoked_by=$2::uuid
        WHERE id=$1::uuid`,
      [CREDENTIAL_A1, UA],
    );
    await finish(app, true);

    await asPublic(app, A, SF_A1);
    const revoked = await scalar(
      app,
      "SELECT * FROM bomi.storefront_credential_lookup('sf_00000000000000aa')",
    );
    record(revoked.status === "revoked", "revoked credential is visible as revoked");
    await finish(app, false);

    await asPublic(app, B, SF_B1);
    const crossTenant = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_storefront_credentials",
    );
    record(crossTenant.count === 0, "credential metadata is tenant-isolated");
    await finish(app, false);
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyTenantAndStorefrontIsolation(_admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await asOperator(app, B, UB);
    const crossTenant = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_storefronts",
    );
    record(
      crossTenant.count === 1,
      "operator B sees only tenant B storefront",
      String(crossTenant.count),
    );
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const productsA1 = await scalar(app, "SELECT count(*)::int AS count FROM commerce_products");
    const zonesA1 = await scalar(app, "SELECT count(*)::int AS count FROM commerce_delivery_zones");
    record(productsA1.count === 1, "public storefront A1 sees only its published product");
    record(zonesA1.count === 1, "public storefront A1 sees only its delivery zone");
    await finish(app, false);

    await asPublic(app, A, SF_A2);
    const productsA2 = await scalar(app, "SELECT count(*)::int AS count FROM commerce_products");
    record(productsA2.count === 1, "sibling storefront A2 is storefront-isolated");
    await finish(app, false);

    await asPublic(app, A, SF_B1);
    const mismatch = await scalar(app, "SELECT count(*)::int AS count FROM commerce_products");
    record(mismatch.count === 0, "storefront/tenant mismatch exposes no catalogue");
    await finish(app, false);
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyCatalogueAndMedia(_admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await asPublic(app, A, SF_A1);
    const price = await scalar(app, "SELECT amount_minor FROM commerce_prices LIMIT 1");
    record(price.amount_minor === 250000, "public catalogue sees server price 250000");
    const media = await scalar(app, "SELECT count(*)::int AS count FROM commerce_media");
    record(media.count === 1, "only approved public media is visible");
    const pending = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_media WHERE status='pending'",
    );
    record(pending.count === 0, "pending media is hidden");
    const privateMedia = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_media WHERE visibility='private'",
    );
    record(privateMedia.count === 0, "private media is hidden");
    await finish(app, false);

    await asOperator(app, A, UA);
    const updated = await app.query(
      "UPDATE commerce_prices SET amount_minor=275000 WHERE variant_id=$1::uuid RETURNING amount_minor",
      [VARIANT_A1],
    );
    record(updated.rows[0]?.amount_minor === 275000, "price writer changes the price list");
    await finish(app, true);

    await asPublic(app, A, SF_A1);
    const changed = await scalar(
      app,
      "SELECT amount_minor FROM commerce_prices WHERE variant_id=$1::uuid",
      [VARIANT_A1],
    );
    record(changed.amount_minor === 275000, "public price follows the authoritative price list");
    await finish(app, false);
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyMediaQuarantineCleanup(admin) {
  const A2 = "aa000000-0000-4000-8000-0000000000a1";
  const B2 = "bb000000-0000-4000-8000-0000000000b1";
  const APPROVED = "aa000000-0000-4000-8000-0000000000a3";
  const EXTERNAL = "aa000000-0000-4000-8000-0000000000a4";
  const RECENT = "aa000000-0000-4000-8000-0000000000a5";
  const appLogin = "bomi_adversarial_login";
  const anonymousLogin = "bomi_anonymous_login";
  const maintenanceLogin = "bomi_media_maintenance_test_login";
  const adversarialUrl = url.replace("postgres:postgres@", `${appLogin}:test@`);
  const anonymousUrl = url.replace("postgres:postgres@", `${anonymousLogin}:test@`);
  const maintenanceUrl = url.replace("postgres:postgres@", `${maintenanceLogin}:test@`);
  const adversarial = new pg.Client({ connectionString: adversarialUrl });
  const anonymous = new pg.Client({ connectionString: anonymousUrl });
  const maintenance = new pg.Client({ connectionString: maintenanceUrl });
  let connected = false;
  try {
    for (const role of [appLogin, anonymousLogin, maintenanceLogin]) {
      await admin.query(
        `DO $role$ BEGIN
           IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN
             EXECUTE 'DROP ROLE ${role}';
           END IF;
         END $role$`,
      );
    }
    await admin.query(
      `CREATE ROLE ${appLogin} LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
    await admin.query(`GRANT bomi_app TO ${appLogin}`);
    await admin.query(
      `CREATE ROLE ${anonymousLogin} LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
    await admin.query(
      `CREATE ROLE ${maintenanceLogin} LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
    await admin.query(`GRANT bomi_media_maintenance TO ${maintenanceLogin}`);

    const grants = await scalar(
      admin,
      `SELECT
         has_function_privilege('bomi_media_maintenance','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS maintenance_candidates,
         has_function_privilege('bomi_media_maintenance','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS maintenance_expire,
         has_function_privilege('bomi_app','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS app_candidates,
         has_function_privilege('bomi_app','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS app_expire,
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS login_candidates,
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS login_expire,
         EXISTS (
           SELECT 1 FROM pg_proc p,
             LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
            WHERE p.oid = 'bomi.storefront_media_quarantine_candidates(integer)'::regprocedure
              AND acl.grantee = 0
         ) AS candidates_public,
         EXISTS (
           SELECT 1 FROM pg_proc p,
             LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
            WHERE p.oid = 'bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure
              AND acl.grantee = 0
         ) AS expire_public,
         has_table_privilege('bomi_media_maintenance','commerce_media','SELECT') AS maintenance_table_select,
         has_table_privilege('bomi_media_maintenance','commerce_media','UPDATE') AS maintenance_table_update,
         has_table_privilege('bomi_media_maintenance','commerce_media','DELETE') AS maintenance_table_delete,
         has_table_privilege('bomi_media_maintenance_owner','commerce_media','SELECT') AS owner_table_select,
         has_table_privilege('bomi_media_maintenance_owner','commerce_media','UPDATE') AS owner_table_update,
         has_table_privilege('bomi_media_maintenance_owner','commerce_media','DELETE') AS owner_table_delete,
         (SELECT rolcanlogin FROM pg_roles WHERE rolname='bomi_media_maintenance_owner') AS owner_login,
         (SELECT rolsuper FROM pg_roles WHERE rolname='bomi_media_maintenance_owner') AS owner_super,
         (SELECT rolbypassrls FROM pg_roles WHERE rolname='bomi_media_maintenance_owner') AS owner_bypassrls,
         (SELECT rolcanlogin FROM pg_roles WHERE rolname='bomi_media_maintenance') AS maintenance_login,
         pg_has_role('bomi_media_maintenance','bomi_media_maintenance_owner','MEMBER') AS maintenance_owner_membership,
         pg_has_role('bomi_app','bomi_media_maintenance','MEMBER') AS app_maintenance_membership,
         pg_has_role('bomi_app','bomi_media_maintenance_owner','MEMBER') AS app_owner_membership,
         pg_has_role('bomi_login','bomi_media_maintenance','MEMBER') AS login_maintenance_membership,
         (SELECT p.proowner::regrole::text FROM pg_proc p WHERE p.oid='bomi.storefront_media_quarantine_candidates(integer)'::regprocedure) AS candidates_owner,
         (SELECT p.proowner::regrole::text FROM pg_proc p WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_owner,
         (SELECT p.prosecdef FROM pg_proc p WHERE p.oid='bomi.storefront_media_quarantine_candidates(integer)'::regprocedure) AS candidates_secdef,
         (SELECT p.prosecdef FROM pg_proc p WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_secdef,
         (SELECT p.proconfig::text FROM pg_proc p WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_config`,
    );
    record(
      grants.maintenance_candidates === true &&
        grants.maintenance_expire === true &&
        grants.app_candidates === false &&
        grants.app_expire === false &&
        grants.login_candidates === false &&
        grants.login_expire === false &&
        grants.candidates_public === false &&
        grants.expire_public === false,
      "cleanup functions are granted only to bomi_media_maintenance, not bomi_app/bomi_login/PUBLIC",
    );
    record(
      grants.maintenance_table_select === false &&
        grants.maintenance_table_update === false &&
        grants.maintenance_table_delete === false,
      "maintenance caller role has no direct commerce_media table privileges",
    );
    record(
      grants.owner_table_select === true &&
        grants.owner_table_update === true &&
        grants.owner_table_delete === false &&
        grants.owner_login === false &&
        grants.owner_super === false &&
        grants.owner_bypassrls === true,
      "function owner is NOLOGIN/NOSUPERUSER BYPASSRLS with only SELECT/UPDATE on commerce_media",
    );
    record(
      grants.maintenance_login === false &&
        grants.maintenance_owner_membership === false &&
        grants.app_maintenance_membership === false &&
        grants.app_owner_membership === false &&
        grants.login_maintenance_membership === false,
      "maintenance roles are not login roles and ordinary app roles cannot become maintenance roles",
    );
    record(
      grants.candidates_owner === "bomi_media_maintenance_owner" &&
        grants.expire_owner === "bomi_media_maintenance_owner" &&
        grants.candidates_secdef === true &&
        grants.expire_secdef === true &&
        String(grants.expire_config ?? "").includes("search_path=pg_catalog"),
      "cleanup functions are SECURITY DEFINER owned by dedicated owner with fixed search_path",
    );

    const fileA = "11111111-1111-4111-8111-111111111111.jpg";
    const fileB = "22222222-2222-4222-8222-222222222222.jpg";
    const fileApproved = "33333333-3333-4333-8333-333333333333.jpg";
    const fileRecent = "44444444-4444-4444-8444-444444444444.jpg";
    await admin.query(
      `INSERT INTO commerce_media
         (id, tenant_id, business_id, bucket, object_key, public_path, content_type, visibility, status, created_by, created_at)
       VALUES
         ($1,$5,$6,'quarantine-test-a',$7,$8,'image/jpeg','public','pending',$9,now()-interval '48 hours'),
         ($2,$10,$11,'quarantine-test-b',$12,$13,'image/jpeg','public','pending',$14,now()-interval '48 hours'),
         ($3,$5,$6,'bomi-public',$15,$15,'image/jpeg','public','approved',$9,now()-interval '48 hours'),
         ($4,$5,$6,'external','external/cleanup-test','https://example.test/cleanup.jpg','image/jpeg','public','pending',$9,now()-interval '48 hours'),
         ($16,$5,$6,'quarantine-test-a',$17,$18,'image/jpeg','public','pending',$9,now())`,
      [
        A2,
        B2,
        APPROVED,
        EXTERNAL,
        A,
        BIZ_A,
        `${A}/commerce-quarantine/${fileA}`,
        `commerce/${fileA}`,
        UA,
        B,
        BIZ_B,
        `${B}/commerce-quarantine/${fileB}`,
        `commerce/${fileB}`,
        UB,
        `commerce/${fileApproved}`,
        RECENT,
        `recent/${fileRecent}`,
        `commerce/${fileRecent}`,
      ],
    );

    // Ordinary app login can set the old GUC and clear all app context, but still cannot invoke.
    await adversarial.connect();
    await anonymous.connect();
    await maintenance.connect();
    connected = true;
    await adversarial.query("BEGIN");
    await adversarial.query("SET LOCAL ROLE bomi_app");
    await adversarial.query("SET LOCAL bomi.media_cleanup = 'on'");
    const appCandidatesDenied = await rejects(adversarial, () =>
      adversarial.query("SELECT * FROM bomi.storefront_media_quarantine_candidates(24)"),
    );
    await adversarial.query("ROLLBACK");

    await adversarial.query("BEGIN");
    await adversarial.query("SET LOCAL ROLE bomi_app");
    await adversarial.query("SET LOCAL bomi.media_cleanup = 'on'");
    const appExpireDenied = await rejects(adversarial, () =>
      adversarial.query("SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24)", [A2]),
    );
    await adversarial.query("ROLLBACK");

    await adversarial.query("BEGIN");
    await adversarial.query("SET LOCAL ROLE bomi_app");
    const appSetMaintenanceRole = await rejects(adversarial, () =>
      adversarial.query("SET LOCAL ROLE bomi_media_maintenance"),
    );
    await adversarial.query("ROLLBACK");

    await adversarial.query("BEGIN");
    await adversarial.query("SET LOCAL ROLE bomi_app");
    const appSetOwnerRole = await rejects(adversarial, () =>
      adversarial.query("SET LOCAL ROLE bomi_media_maintenance_owner"),
    );
    await adversarial.query("ROLLBACK");
    record(
      appCandidatesDenied && appExpireDenied,
      "ordinary bomi_app cannot invoke cleanup by setting bomi.media_cleanup and clearing context",
    );
    record(
      appSetMaintenanceRole && appSetOwnerRole,
      "ordinary app login cannot SET ROLE to maintenance caller or owner",
    );

    // Anonymous/unprivileged login cannot invoke either function.
    const anonymousCandidatesDenied = await rejects(anonymous, () =>
      anonymous.query("SELECT * FROM bomi.storefront_media_quarantine_candidates(24)"),
    );
    const anonymousExpireDenied = await rejects(anonymous, () =>
      anonymous.query("SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24)", [A2]),
    );
    record(
      anonymousCandidatesDenied && anonymousExpireDenied,
      "anonymous/unprivileged role cannot invoke cleanup functions",
    );

    // Dedicated maintenance login must SET ROLE to bomi_media_maintenance; direct calls denied
    // (NOINHERIT), and even the maintenance group has no direct table access.
    const directMaintenanceDenied = await rejects(maintenance, () =>
      maintenance.query("SELECT * FROM bomi.storefront_media_quarantine_candidates(24)"),
    );
    record(
      directMaintenanceDenied,
      "maintenance login without SET ROLE does not inherit cleanup function access",
    );

    await maintenance.query("BEGIN");
    await maintenance.query("SET LOCAL ROLE bomi_media_maintenance");
    const maintenanceTableDenied = await rejects(maintenance, () =>
      maintenance.query("SELECT count(*) FROM commerce_media"),
    );
    await maintenance.query("ROLLBACK");
    record(
      maintenanceTableDenied,
      "maintenance caller role cannot read commerce_media directly",
    );

    await maintenance.query("BEGIN");
    await maintenance.query("SET LOCAL ROLE bomi_media_maintenance");
    const candidates = await maintenance.query(
      "SELECT media_id, tenant_id FROM bomi.storefront_media_quarantine_candidates(24)",
    );
    const candidateIds = new Set(candidates.rows.map((row) => row.media_id));
    const tenantById = Object.fromEntries(
      candidates.rows.map((row) => [row.media_id, row.tenant_id]),
    );
    record(
      candidateIds.has(A2) &&
        candidateIds.has(B2) &&
        !candidateIds.has(APPROVED) &&
        !candidateIds.has(EXTERNAL) &&
        !candidateIds.has(RECENT),
      "maintenance candidates include only old pending managed A/B; approved/external/recent protected",
    );
    record(
      tenantById[A2] === A && tenantById[B2] === B,
      "cleanup candidates preserve tenant ownership",
    );
    const expiredA = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [A2],
    );
    const expiredApproved = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [APPROVED],
    );
    const expiredExternal = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [EXTERNAL],
    );
    const expiredRecent = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [RECENT],
    );
    await maintenance.query("COMMIT");
    record(expiredA.expired === true, "trusted maintenance role can expire an eligible pending record");
    record(
      expiredApproved.expired === false &&
        expiredExternal.expired === false &&
        expiredRecent.expired === false,
      "approved, external and non-expired records cannot be expired",
    );
    const afterA = await scalar(admin, "SELECT status FROM commerce_media WHERE id=$1::uuid", [A2]);
    const afterB = await scalar(admin, "SELECT status FROM commerce_media WHERE id=$1::uuid", [B2]);
    const afterApproved = await scalar(
      admin,
      "SELECT status FROM commerce_media WHERE id=$1::uuid",
      [APPROVED],
    );
    const afterRecent = await scalar(
      admin,
      "SELECT status FROM commerce_media WHERE id=$1::uuid",
      [RECENT],
    );
    record(
      afterA.status === "withdrawn" &&
        afterB.status === "pending" &&
        afterApproved.status === "approved" &&
        afterRecent.status === "pending",
      "expiry affects only targeted tenant pending record; tenant B and approved/recent remain protected",
    );
  } finally {
    await adversarial.end().catch(() => {});
    await anonymous.end().catch(() => {});
    await maintenance.end().catch(() => {});
    await admin.query(
      "DELETE FROM commerce_media WHERE id = ANY($1::uuid[])",
      [[A2, B2, APPROVED, EXTERNAL, RECENT]],
    );
    if (connected) {
      await admin.query(`REVOKE bomi_app FROM ${appLogin}`).catch(() => {});
      await admin.query(`REVOKE bomi_media_maintenance FROM ${maintenanceLogin}`).catch(() => {});
      await admin.query(`DROP ROLE ${appLogin}`).catch(() => {});
      await admin.query(`DROP ROLE ${anonymousLogin}`).catch(() => {});
      await admin.query(`DROP ROLE ${maintenanceLogin}`).catch(() => {});
    }
  }
}

async function verifyMigrationAclReconciliation(admin) {
  const legacyRole = "bomi_legacy_app_role";
  const cancellation = "bomi.storefront_media_quarantine_candidates(integer)";
  const expire = "bomi.storefront_media_quarantine_expire(uuid, integer)";
  try {
    await admin.query(`DROP ROLE IF EXISTS ${legacyRole}`);
    await admin.query(
      `CREATE ROLE ${legacyRole} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`,
    );
    // Simulate pre-existing legacy ACLs, including a direct grant to bomi_login.
    await admin.query(`GRANT EXECUTE ON FUNCTION ${cancellation} TO bomi_login, ${legacyRole}`);
    await admin.query(`GRANT EXECUTE ON FUNCTION ${expire} TO bomi_login, ${legacyRole}`);
    await admin.query(`GRANT EXECUTE ON FUNCTION ${cancellation} TO PUBLIC`);

    const before = await scalar(
      admin,
      `SELECT
         has_function_privilege('bomi_login','${cancellation}','EXECUTE') AS login_candidates,
         has_function_privilege('bomi_login','${expire}','EXECUTE') AS login_expire,
         has_function_privilege('${legacyRole}','${cancellation}','EXECUTE') AS legacy_candidates,
         has_function_privilege('${legacyRole}','${expire}','EXECUTE') AS legacy_expire`,
    );
    record(
      before.login_candidates === true &&
        before.login_expire === true &&
        before.legacy_candidates === true &&
        before.legacy_expire === true,
      "legacy candidate/expire ACL grants to bomi_login and another app role are simulated",
    );

    // Re-apply the migration over pre-existing functions/grants to test ACL reconciliation
    // (CREATE OR REPLACE preserves ACLs on the existing candidates function).
    const migrationSql = readFileSync(
      path.join(root, "database/migrations/0035_storefront_media_quarantine_cleanup.sql"),
      "utf8",
    );
    await admin.query(migrationSql);

    const after = await scalar(
      admin,
      `SELECT
         has_function_privilege('bomi_login','${cancellation}','EXECUTE') AS login_candidates,
         has_function_privilege('bomi_login','${expire}','EXECUTE') AS login_expire,
         has_function_privilege('bomi_app','${cancellation}','EXECUTE') AS app_candidates,
         has_function_privilege('bomi_app','${expire}','EXECUTE') AS app_expire,
         has_function_privilege('${legacyRole}','${cancellation}','EXECUTE') AS legacy_candidates,
         has_function_privilege('${legacyRole}','${expire}','EXECUTE') AS legacy_expire,
         has_function_privilege('bomi_media_maintenance','${cancellation}','EXECUTE') AS maintenance_candidates,
         has_function_privilege('bomi_media_maintenance','${expire}','EXECUTE') AS maintenance_expire,
         has_function_privilege('bomi_media_maintenance_owner','${cancellation}','EXECUTE') AS owner_candidates,
         has_function_privilege('bomi_media_maintenance_owner','${expire}','EXECUTE') AS owner_expire`,
    );
    record(
      after.login_candidates === false &&
        after.login_expire === false &&
        after.app_candidates === false &&
        after.app_expire === false &&
        after.legacy_candidates === false &&
        after.legacy_expire === false,
      "migration ACL reconciliation removes legacy bomi_login/other-app-role grants from both functions",
    );
    record(
      after.maintenance_candidates === true &&
        after.maintenance_expire === true &&
        after.owner_candidates === true &&
        after.owner_expire === true,
      "only maintenance caller role and function owner retain effective execute privilege",
    );

    const acl = await scalar(
      admin,
      `SELECT
         bool_and(
           acl.grantee = proc.proowner
           OR acl.grantee = (SELECT oid FROM pg_roles WHERE rolname='bomi_media_maintenance')
         ) AS only_owner_and_maintenance,
         bool_and(acl.grantee <> 0) AS no_public,
         count(*)::int AS acl_entries
       FROM pg_proc AS proc
       CROSS JOIN LATERAL aclexplode(
         COALESCE(proc.proacl, acldefault('f', proc.proowner))
       ) AS acl
       WHERE proc.oid IN ('${cancellation}'::regprocedure, '${expire}'::regprocedure)`,
    );
    record(
      acl.only_owner_and_maintenance === true &&
        acl.no_public === true &&
        acl.acl_entries >= 2,
      "function ACL rows contain only the function owner and maintenance caller role",
    );
  } finally {
    await admin.query(`DROP ROLE IF EXISTS ${legacyRole}`).catch(() => {});
  }
}

async function verifyMigrationAdminOwnershipTransfer(admin) {
  const adminRole = "bomi_migration_admin_test";
  const freshDatabase = "bomi_migration_acl_test";
  const migrationSql = readFileSync(
    path.join(root, "database/migrations/0035_storefront_media_quarantine_cleanup.sql"),
    "utf8",
  );
  let migrationAdmin;
  let freshAdmin;
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${freshDatabase}`);
    await admin.query(`DROP ROLE IF EXISTS ${adminRole}`);
    await admin.query(
      `CREATE ROLE ${adminRole} LOGIN PASSWORD 'test'
         NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT BYPASSRLS`,
    );
    await admin.query(`CREATE DATABASE ${freshDatabase} OWNER ${adminRole}`);
    // Allow this non-superuser migration administrator to administer the cluster roles
    // migration 0035 touches. These are migration prerequisites (not application grants).
    // Ownership transfer requires SET ROLE to the owner-to-be; rerunning the
    // migration over functions already owned by it also requires inherited
    // privileges (e.g. INHERIT TRUE on this membership) or an equivalent
    // migration-admin setup. These are migration prerequisites, not application grants.
    await admin.query(
      `GRANT bomi_media_maintenance_owner TO ${adminRole} WITH ADMIN OPTION, INHERIT TRUE, SET TRUE`,
    );
    await admin.query(`GRANT bomi_media_maintenance TO ${adminRole} WITH ADMIN OPTION`);
    await admin.query(`GRANT bomi_app TO ${adminRole} WITH ADMIN OPTION`);
    await admin.query(`GRANT bomi_login TO ${adminRole} WITH ADMIN OPTION`);

    const freshUrl = url
      .replace("postgres:postgres@", `${adminRole}:test@`)
      .replace(/\/bomi_storefront_commerce$/, `/${freshDatabase}`);
    migrationAdmin = new pg.Client({ connectionString: freshUrl });
    await migrationAdmin.connect();
    const freshPostgresUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${freshDatabase}`;
    freshAdmin = new pg.Client({ connectionString: freshPostgresUrl });
    await freshAdmin.connect();
    const identity = await scalar(
      migrationAdmin,
      "SELECT current_user AS role, rolsuper, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname=current_user",
    );
    record(
      identity.role === adminRole &&
        identity.rolsuper === false &&
        identity.rolcreaterole === true &&
        identity.rolbypassrls === true,
      "non-superuser migration admin has CREATEROLE+BYPASSRLS (intended hosted admin model)",
    );
    // Prove CREATEROLE+BYPASSRLS can create a BYPASSRLS owner role from this admin.
    await migrationAdmin.query(
      `CREATE ROLE bomi_migration_privcheck NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT BYPASSRLS`,
    );
    await migrationAdmin.query("DROP ROLE bomi_migration_privcheck");
    record(true, "non-superuser migration admin can create NOLOGIN BYPASSRLS function owner role");

    await migrationAdmin.query(`
      CREATE SCHEMA bomi;
      CREATE TABLE public.commerce_media (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id uuid NOT NULL,
        business_id uuid NOT NULL,
        bucket text NOT NULL,
        object_key text NOT NULL,
        public_path text NOT NULL,
        content_type text NOT NULL,
        byte_size bigint,
        visibility text NOT NULL,
        status text NOT NULL,
        created_by uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await migrationAdmin.query(migrationSql);
    const ownership = await scalar(
      freshAdmin,
      `SELECT
         (SELECT p.proowner::regrole::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_candidates(integer)'::regprocedure) AS candidates_owner,
         (SELECT p.proowner::regrole::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_owner,
         has_schema_privilege('bomi_media_maintenance_owner','bomi','USAGE') AS owner_schema_usage,
         has_schema_privilege('bomi_media_maintenance_owner','bomi','CREATE') AS owner_schema_create,
         has_schema_privilege('bomi_media_maintenance','bomi','USAGE') AS maintenance_schema_usage,
         has_schema_privilege('bomi_media_maintenance','bomi','CREATE') AS maintenance_schema_create`,
    );
    record(
      ownership.candidates_owner === "bomi_media_maintenance_owner" &&
        ownership.expire_owner === "bomi_media_maintenance_owner" &&
        ownership.owner_schema_usage === true &&
        ownership.owner_schema_create === false &&
        ownership.maintenance_schema_usage === true &&
        ownership.maintenance_schema_create === false,
      "non-superuser migration admin transfers ownership and revokes temporary schema CREATE",
    );
    await verifyMaintenanceHardeningState(
      freshAdmin,
      freshPostgresUrl,
      "non-superuser fresh migration",
    );

    // Simulate pre-existing legacy function ACLs (fixture setup via test superuser),
    // then prove the non-superuser migration admin can rerun 0035 over existing
    // functions owned by the dedicated owner and reconcile those ACLs.
    await freshAdmin.query(
      `GRANT EXECUTE ON FUNCTION bomi.storefront_media_quarantine_candidates(integer) TO bomi_login`,
    );
    await freshAdmin.query(
      `GRANT EXECUTE ON FUNCTION bomi.storefront_media_quarantine_expire(uuid, integer) TO bomi_login`,
    );
    const legacyBeforeRerun = await scalar(
      freshAdmin,
      `SELECT
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS login_candidates,
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS login_expire`,
    );
    await migrationAdmin.query(migrationSql);
    const rerunState = await scalar(
      freshAdmin,
      `SELECT
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS login_candidates,
         has_function_privilege('bomi_login','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS login_expire,
         has_function_privilege('bomi_app','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS app_candidates,
         has_function_privilege('bomi_app','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS app_expire,
         has_function_privilege('bomi_media_maintenance','bomi.storefront_media_quarantine_candidates(integer)','EXECUTE') AS maintenance_candidates,
         has_function_privilege('bomi_media_maintenance','bomi.storefront_media_quarantine_expire(uuid,integer)','EXECUTE') AS maintenance_expire,
         (SELECT p.proowner::regrole::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_candidates(integer)'::regprocedure) AS candidates_owner,
         (SELECT p.proowner::regrole::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_owner,
         (SELECT p.proacl::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_candidates(integer)'::regprocedure) AS candidates_acl,
         (SELECT p.proacl::text FROM pg_proc p
           WHERE p.oid='bomi.storefront_media_quarantine_expire(uuid,integer)'::regprocedure) AS expire_acl`,
    );
    record(
      legacyBeforeRerun.login_candidates === true && legacyBeforeRerun.login_expire === true,
      "non-superuser rerun fixture has legacy bomi_login execute grants on both functions",
    );
    record(
      rerunState.login_candidates === false &&
        rerunState.login_expire === false &&
        rerunState.app_candidates === false &&
        rerunState.app_expire === false &&
        rerunState.maintenance_candidates === true &&
        rerunState.maintenance_expire === true &&
        rerunState.candidates_owner === "bomi_media_maintenance_owner" &&
        rerunState.expire_owner === "bomi_media_maintenance_owner",
      "non-superuser migration admin reruns 0035 and reconciles legacy ACLs while retaining dedicated owner",
    );
    await verifyMaintenanceHardeningState(
      freshAdmin,
      freshPostgresUrl,
      "non-superuser migration rerun",
    );
  } finally {
    await freshAdmin?.end().catch(() => {});
    await migrationAdmin?.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${freshDatabase}`).catch(() => {});
    await admin.query(`DROP ROLE IF EXISTS bomi_migration_privcheck`).catch(() => {});
    if (await admin.query(`SELECT 1 FROM pg_roles WHERE rolname=$1`, [adminRole]).then((r) => r.rowCount)) {
      await admin.query(`REVOKE bomi_media_maintenance_owner FROM ${adminRole}`).catch(() => {});
      await admin.query(`REVOKE bomi_media_maintenance FROM ${adminRole}`).catch(() => {});
      await admin.query(`REVOKE bomi_app FROM ${adminRole}`).catch(() => {});
      await admin.query(`REVOKE bomi_login FROM ${adminRole}`).catch(() => {});
      await admin.query(`DROP ROLE ${adminRole}`).catch(() => {});
    }
  }
}

async function verifyMaintenanceHardeningState(client, postgresUrl, label) {
  const candidates = "bomi.storefront_media_quarantine_candidates(integer)";
  const expire = "bomi.storefront_media_quarantine_expire(uuid, integer)";
  const ids = [
    "cc000000-0000-4000-8000-000000000001",
    "cc000000-0000-4000-8000-000000000002",
    "cc000000-0000-4000-8000-000000000003",
    "cc000000-0000-4000-8000-000000000004",
  ];
  const [oldId, approvedId, externalId, recentId] = ids;
  const state = await scalar(
    client,
    `WITH
       denied_roles(role_name) AS (
         VALUES ('bomi_app'),('bomi_login'),('anon'),('authenticated'),('service_role')
       ),
       functions(fn) AS (
         VALUES ('${candidates}'),('${expire}')
       ),
       acl_rows AS (
         SELECT p.oid, p.proowner, acl.grantee, acl.privilege_type
           FROM pg_proc p
           CROSS JOIN LATERAL aclexplode(
             COALESCE(p.proacl, acldefault('f', p.proowner))
           ) AS acl
          WHERE p.oid IN ('${candidates}'::regprocedure, '${expire}'::regprocedure)
       )
     SELECT
       (SELECT p.proowner::regrole::text FROM pg_proc p
         WHERE p.oid='${candidates}'::regprocedure) AS candidates_owner,
       (SELECT p.proowner::regrole::text FROM pg_proc p
         WHERE p.oid='${expire}'::regprocedure) AS expire_owner,
       has_schema_privilege('bomi_media_maintenance_owner','bomi','USAGE') AS owner_schema_usage,
       has_schema_privilege('bomi_media_maintenance_owner','bomi','CREATE') AS owner_schema_create,
       has_schema_privilege('bomi_media_maintenance','bomi','USAGE') AS maintenance_schema_usage,
       has_schema_privilege('bomi_media_maintenance','bomi','CREATE') AS maintenance_schema_create,
       has_schema_privilege('bomi_media_maintenance_owner','public','USAGE') AS owner_public_usage,
       has_schema_privilege('bomi_media_maintenance_owner','public','CREATE') AS owner_public_create,
       has_function_privilege('bomi_media_maintenance','${candidates}','EXECUTE') AS maintenance_candidates,
       has_function_privilege('bomi_media_maintenance','${expire}','EXECUTE') AS maintenance_expire,
       has_function_privilege('bomi_media_maintenance_owner','${candidates}','EXECUTE') AS owner_candidates,
       has_function_privilege('bomi_media_maintenance_owner','${expire}','EXECUTE') AS owner_expire,
       NOT EXISTS (
         SELECT 1 FROM denied_roles CROSS JOIN functions
          WHERE has_function_privilege(denied_roles.role_name, functions.fn, 'EXECUTE')
       ) AS denied_roles_cannot_execute,
       NOT EXISTS (
         SELECT 1 FROM denied_roles
         CROSS JOIN (VALUES ('bomi_media_maintenance'),('bomi_media_maintenance_owner'))
           AS target(role_name)
          WHERE pg_has_role(denied_roles.role_name, target.role_name, 'MEMBER')
       ) AS denied_roles_have_no_maintenance_membership,
       pg_has_role('bomi_media_maintenance','bomi_media_maintenance_owner','MEMBER') AS maintenance_owner_membership,
       pg_has_role('bomi_media_maintenance_owner','bomi_media_maintenance','MEMBER') AS owner_maintenance_membership,
       (SELECT count(*)::int FROM acl_rows WHERE grantee = 0) AS public_function_grants,
       (SELECT count(*)::int FROM acl_rows
         WHERE grantee <> proowner
           AND grantee <> (SELECT oid FROM pg_roles WHERE rolname='bomi_media_maintenance'))
         AS unexpected_function_grants,
       (SELECT count(*)::int FROM acl_rows WHERE privilege_type <> 'EXECUTE')
         AS non_execute_function_grants,
       (SELECT count(*)::int FROM acl_rows) AS function_acl_entries,
       (SELECT count(DISTINCT oid)::int FROM acl_rows) AS functions_with_acl,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','SELECT') AS owner_table_select,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','UPDATE') AS owner_table_update,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','INSERT') AS owner_table_insert,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','DELETE') AS owner_table_delete,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','TRUNCATE') AS owner_table_truncate,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','REFERENCES') AS owner_table_references,
       has_table_privilege('bomi_media_maintenance_owner','public.commerce_media','TRIGGER') AS owner_table_trigger,
       has_table_privilege('bomi_media_maintenance','public.commerce_media','SELECT') AS maintenance_table_select,
       has_table_privilege('bomi_media_maintenance','public.commerce_media','UPDATE') AS maintenance_table_update,
       has_table_privilege('bomi_media_maintenance','public.commerce_media','INSERT') AS maintenance_table_insert,
       has_table_privilege('bomi_media_maintenance','public.commerce_media','DELETE') AS maintenance_table_delete,
       has_table_privilege('bomi_media_maintenance','public.commerce_media','TRUNCATE') AS maintenance_table_truncate`,
  );
  record(
    state.candidates_owner === "bomi_media_maintenance_owner" &&
      state.expire_owner === "bomi_media_maintenance_owner" &&
      state.owner_schema_usage === true &&
      state.owner_schema_create === false &&
      state.owner_public_usage === true &&
      state.owner_public_create === false &&
      state.maintenance_schema_usage === true &&
      state.maintenance_schema_create === false &&
      state.maintenance_candidates === true &&
      state.maintenance_expire === true &&
      state.owner_candidates === true &&
      state.owner_expire === true,
    `${label}: owner owns both functions, retains schema USAGE, and has no schema CREATE after transfer`,
  );
  record(
    state.denied_roles_cannot_execute === true &&
      state.denied_roles_have_no_maintenance_membership === true &&
      state.maintenance_owner_membership === false &&
      state.owner_maintenance_membership === false &&
      state.public_function_grants === 0 &&
      state.unexpected_function_grants === 0 &&
      state.non_execute_function_grants === 0 &&
      state.function_acl_entries === 4 &&
      state.functions_with_acl === 2,
    `${label}: app roles/PUBLIC denied execute; no unexpected function grants or role memberships`,
  );
  record(
    state.owner_table_select === true &&
      state.owner_table_update === true &&
      state.owner_table_insert === false &&
      state.owner_table_delete === false &&
      state.owner_table_truncate === false &&
      state.owner_table_references === false &&
      state.owner_table_trigger === false &&
      state.maintenance_table_select === false &&
      state.maintenance_table_update === false &&
      state.maintenance_table_insert === false &&
      state.maintenance_table_delete === false &&
      state.maintenance_table_truncate === false,
    `${label}: owner retains only SELECT/UPDATE table privileges; maintenance role has none`,
  );

  await client.query("DELETE FROM commerce_media WHERE id = ANY($1::uuid[])", [ids]);
  await client.query(
    `INSERT INTO commerce_media
       (id, tenant_id, business_id, bucket, object_key, public_path, content_type, visibility, status, created_by, created_at)
     VALUES
       ($1,$5,$6,'quarantine-hardening',$7,$8,'image/jpeg','public','pending',$9,now()-interval '48 hours'),
       ($2,$5,$6,'bomi-public',$10,$10,'image/jpeg','public','approved',$9,now()-interval '48 hours'),
       ($3,$5,$6,'external','hardening/external.jpg','https://example.test/hardening.jpg','image/jpeg','public','pending',$9,now()-interval '48 hours'),
       ($4,$5,$6,'quarantine-hardening',$11,$12,'image/jpeg','public','pending',$9,now())`,
    [
      oldId,
      approvedId,
      externalId,
      recentId,
      A,
      BIZ_A,
      `${A}/commerce-quarantine/hardening-old.jpg`,
      "commerce/hardening-old.jpg",
      UA,
      "commerce/hardening-approved.jpg",
      `${A}/commerce-quarantine/hardening-recent.jpg`,
      "commerce/hardening-recent.jpg",
    ],
  );

  const maintenanceUrl = postgresUrl.replace(
    "postgresql://postgres:postgres@",
    "postgresql://bomi_hardening_maintenance_login:test@",
  );
  const maintenance = new pg.Client({ connectionString: maintenanceUrl });
  try {
    await maintenance.connect();
    const directDenied = await rejects(maintenance, () =>
      maintenance.query(`SELECT * FROM bomi.storefront_media_quarantine_candidates(24)`),
    );
    await maintenance.query("BEGIN");
    await maintenance.query("SET LOCAL ROLE bomi_media_maintenance");
    const candidateRows = await maintenance.query(
      "SELECT media_id FROM bomi.storefront_media_quarantine_candidates(24)",
    );
    const candidateIds = new Set(candidateRows.rows.map((row) => row.media_id));
    const expireApproved = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [approvedId],
    );
    const expireExternal = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [externalId],
    );
    const expireRecent = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [recentId],
    );
    const expireOld = await scalar(
      maintenance,
      "SELECT bomi.storefront_media_quarantine_expire($1::uuid, 24) AS expired",
      [oldId],
    );
    await maintenance.query("ROLLBACK");
    record(
      directDenied === true &&
        candidateIds.has(oldId) &&
        !candidateIds.has(approvedId) &&
        !candidateIds.has(externalId) &&
        !candidateIds.has(recentId) &&
        expireApproved.expired === false &&
        expireExternal.expired === false &&
        expireRecent.expired === false &&
        expireOld.expired === true,
      `${label}: maintenance-role path executes both functions with eligible-only restrictions`,
    );

    const boundRejections = [];
    for (const [sql, params] of [
      [`SELECT * FROM bomi.storefront_media_quarantine_candidates($1::integer)`, [0]],
      [`SELECT * FROM bomi.storefront_media_quarantine_candidates($1::integer)`, [721]],
      [`SELECT * FROM bomi.storefront_media_quarantine_candidates($1::integer)`, [null]],
      [
        `SELECT bomi.storefront_media_quarantine_expire($1::uuid, $2::integer)`,
        [oldId, 0],
      ],
      [
        `SELECT bomi.storefront_media_quarantine_expire($1::uuid, $2::integer)`,
        [oldId, 721],
      ],
      [
        `SELECT bomi.storefront_media_quarantine_expire($1::uuid, $2::integer)`,
        [oldId, null],
      ],
    ]) {
      await maintenance.query("BEGIN");
      await maintenance.query("SET LOCAL ROLE bomi_media_maintenance");
      boundRejections.push(
        await rejects(maintenance, () => maintenance.query(sql, params)),
      );
      await maintenance.query("ROLLBACK");
    }
    record(
      boundRejections.every(Boolean),
      `${label}: retention bounds 1..720 reject 0, 721 and NULL for both functions`,
    );
  } finally {
    await maintenance.end().catch(() => {});
    await client
      .query("DELETE FROM commerce_media WHERE id = ANY($1::uuid[])", [ids])
      .catch(() => {});
  }
}

async function verifyDelivery(_admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await asPublic(app, A, SF_A1);
    const covered = await scalar(
      app,
      `SELECT count(*)::int AS count FROM commerce_delivery_zone_areas
        WHERE coverage_level='locality' AND locality_id=$1::uuid`,
      [LOCALITY],
    );
    record(covered.count === 1, "locality delivery coverage is configured");
    const slots = await scalar(app, "SELECT count(*)::int AS count FROM commerce_delivery_slots");
    record(slots.count === 1, "delivery slot is visible to the storefront");
    await finish(app, false);

    await asPublic(app, A, SF_A2);
    const slotsA2 = await scalar(app, "SELECT count(*)::int AS count FROM commerce_delivery_slots");
    record(slotsA2.count === 0, "sibling storefront cannot read A1 slots");
    await finish(app, false);
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyPermissionEnforcement(admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await admin.query(
      `UPDATE commerce_permission_grants SET status='revoked'
        WHERE permission_id=(SELECT id FROM permissions WHERE code='commerce.catalogue.write')`,
    );
    await asOperator(app, A, UA);
    const denied = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_products (tenant_id,business_id,slug,name,created_by)
         VALUES ($1,$2,'denied-product','Denied',$3)`,
        [A, BIZ_A, UA],
      ),
    );
    record(denied, "operator without commerce.catalogue.write is denied by RLS");
    await finish(app, false);

    await admin.query(
      `UPDATE commerce_permission_grants SET status='active'
        WHERE permission_id=(SELECT id FROM permissions WHERE code='commerce.catalogue.write')`,
    );
    await asOperator(app, A, UA);
    const allowed = await app.query(
      `INSERT INTO commerce_products (tenant_id,business_id,slug,name,created_by)
       VALUES ($1,$2,'allowed-product','Allowed',$3) RETURNING id`,
      [A, BIZ_A, UA],
    );
    record(Boolean(allowed.rows[0]), "operator with the exact grant can create a product");
    await finish(app, false);

    await admin.query(
      `UPDATE commerce_permission_grants SET status='revoked'
        WHERE permission_id=(SELECT id FROM permissions WHERE code='commerce.catalogue.read')`,
    );
    await asOperator(app, A, UA);
    const readDenied = await scalar(app, "SELECT count(*)::int AS count FROM commerce_products");
    record(
      readDenied.count === 0,
      "operator without commerce.catalogue.read is denied catalogue reads",
    );
    await finish(app, false);
    await admin.query(
      `UPDATE commerce_permission_grants SET status='active'
        WHERE permission_id=(SELECT id FROM permissions WHERE code='commerce.catalogue.read')`,
    );

    await admin.query(
      `UPDATE commerce_permission_grants SET status='revoked'
        WHERE permission_id IN (
          SELECT id FROM permissions
           WHERE code IN ('commerce.delivery.write', 'commerce.storefront.write', 'commerce.order.read')
        )`,
    );
    await asOperator(app, A, UA);
    const deliveryDenied = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_delivery_zones",
    );
    record(
      deliveryDenied.count === 0,
      "operator without delivery/order/storefront read authority is denied delivery reads",
    );
    await finish(app, false);
    await admin.query(
      `UPDATE commerce_permission_grants SET status='active'
        WHERE permission_id IN (
          SELECT id FROM permissions
           WHERE code IN ('commerce.delivery.write', 'commerce.storefront.write', 'commerce.order.read')
        )`,
    );
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyQuotesOrdersAndConsent(admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await asPublic(app, A, SF_A1);
    const customer = await app.query(
      `SELECT id, status FROM bomi.storefront_guest_customer($1::uuid,'Ada Guest',NULL,'08000000000')`,
      [SF_A1],
    );
    record(Boolean(customer.rows[0]), "guest customer is created without an operator account");
    const customerId = customer.rows[0].id;
    await app.query(
      `INSERT INTO commerce_consents
         (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
       VALUES ($1,$2,$3,$4,'privacy',true,'{"source":"storefront"}')`,
      [A, customerId, SF_A1, POLICY_PRIVACY],
    );
    record(true, "privacy consent evidence is recorded");
    await app.query(
      `INSERT INTO commerce_consents
         (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
       VALUES ($1,$2,$3,$4,'marketing',false,'{"source":"storefront"}')`,
      [A, customerId, SF_A1, POLICY_MARKETING],
    );
    record(true, "marketing consent is a separate row");
    await finish(app, true);

    const linked = await scalar(
      admin,
      "SELECT count(*)::int AS count FROM commerce_customer_storefronts WHERE customer_id=$1::uuid",
      [customerId],
    );
    record(linked.count === 1, "guest customer is linked to the storefront");

    await asPublic(app, A, SF_A1);
    const badConsent = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_consents
           (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
         VALUES ($1,$2,$3,$4,'privacy',true,'{}')`,
        [A, customerId, SF_A1, "00000000-0000-0000-0000-000000000099"],
      ),
    );
    record(badConsent, "consent cannot reference an unknown policy version");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const mismatchedConsent = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_consents
           (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
         VALUES ($1,$2,$3,$4,'privacy',true,'{}')`,
        [A, customerId, SF_A1, POLICY_MARKETING],
      ),
    );
    record(mismatchedConsent, "consent type must match the policy version type");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const quote = await app.query(
      `INSERT INTO commerce_quotes
         (tenant_id,storefront_id,business_id,currency_code,subtotal_minor,delivery_fee_minor,
          total_minor,fulfilment_method,delivery_zone_id,delivery_address,request_fingerprint,expires_at)
       VALUES ($1,$2,$3,'NGN',275000,50000,325000,'delivery',$4,'{"line1":"1 Test Road"}','quote-fingerprint',now()+interval '30 minutes')
       RETURNING id`,
      [A, SF_A1, BIZ_A, ZONE_A1],
    );
    const quoteId = quote.rows[0].id;
    await app.query(
      `INSERT INTO commerce_quote_lines
         (tenant_id,quote_id,product_id,variant_id,quantity,unit_price_minor,line_total_minor,product_name,variant_name)
       VALUES ($1,$2,$3,$4,1,275000,275000,'Jollof One','Plate')`,
      [A, quoteId, PRODUCT_A1, VARIANT_A1],
    );
    record(Boolean(quoteId), "server-authoritative quote and line are recorded");
    await finish(app, true);

    await asPublic(app, A, SF_A1);
    const order = await app.query(
      `INSERT INTO commerce_orders
         (tenant_id,storefront_id,business_id,branch_id,customer_id,quote_id,public_reference,status,
          payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,fulfilment_method,
          delivery_zone_id,contact_name,contact_phone,guest_access_token_hash,
          guest_access_token_expires_at,idempotency_key,request_fingerprint)
       VALUES ($1,$2,$3,$4,$5,$6,'ORD-ABCDEF123456','pending','not_required','NGN',275000,50000,325000,
               'delivery',$7,'Ada Guest','08000000000',$8,now()+interval '30 days','idem-key-0001','order-fingerprint')
       RETURNING id`,
      [A, SF_A1, BIZ_A, BRANCH_A, customerId, quoteId, ZONE_A1, sha256("guest-token-value-0001")],
    );
    const orderId = order.rows[0].id;
    await app.query(
      `INSERT INTO commerce_order_lines
         (tenant_id,order_id,product_id,variant_id,sku,quantity,unit_price_minor,line_total_minor,product_name,variant_name)
       VALUES ($1,$2,$3,$4,'JOL-1',1,275000,275000,'Jollof One','Plate')`,
      [A, orderId, PRODUCT_A1, VARIANT_A1],
    );
    record(Boolean(orderId), "guest order and line snapshot are recorded");
    await finish(app, true);

    await asPublic(app, A, SF_A1);
    const duplicate = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_orders
           (tenant_id,storefront_id,business_id,customer_id,quote_id,public_reference,status,
            payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,fulfilment_method,
            delivery_zone_id,contact_name,contact_phone,guest_access_token_hash,
            guest_access_token_expires_at,idempotency_key,request_fingerprint)
         VALUES ($1,$2,$3,$4,$5,'ORD-ABCDEF123457','pending','not_required','NGN',275000,50000,325000,
                 'delivery',$6,'Ada Guest','08000000000',$7,now()+interval '30 days','idem-key-0001','different')`,
        [A, SF_A1, BIZ_A, customerId, quoteId, ZONE_A1, sha256("other")],
      ),
    );
    record(duplicate, "idempotency key is unique per storefront");
    await finish(app, false);

    const customerB = await admin.query(
      `INSERT INTO commerce_customers (tenant_id,business_id,full_name,phone,status)
       VALUES ($1,$2,'Tenant B Guest','08099999999','guest') RETURNING id`,
      [B, BIZ_B],
    );
    const customerBId = customerB.rows[0].id;

    await asPublic(app, A, SF_A1);
    const crossCustomerOrder = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_orders
           (tenant_id,storefront_id,business_id,branch_id,customer_id,public_reference,status,
            payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,fulfilment_method,
            contact_name,contact_phone,guest_access_token_hash,guest_access_token_expires_at,
            idempotency_key,request_fingerprint)
         VALUES ($1,$2,$3,$4,$5,'ORD-CROSS123456','pending','not_required','NGN',0,0,0,'collection',
                 'Tenant B Guest','08099999999',$6,now()+interval '30 days','idem-cross-0001','cross')`,
        [A, SF_A1, BIZ_A, BRANCH_A, customerBId, sha256("cross")],
      ),
    );
    record(crossCustomerOrder, "order cannot bind another business customer");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const crossZoneOrder = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_orders
           (tenant_id,storefront_id,business_id,branch_id,customer_id,public_reference,status,
            payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,fulfilment_method,
            delivery_zone_id,contact_name,contact_phone,guest_access_token_hash,guest_access_token_expires_at,
            idempotency_key,request_fingerprint)
         VALUES ($1,$2,$3,$4,$5,'ORD-CROSSZONE01','pending','not_required','NGN',0,0,0,'delivery',
                 $6,'Ada Guest','08000000000',$7,now()+interval '30 days','idem-cross-0002','cross-zone')`,
        [A, SF_A1, BIZ_A, BRANCH_A, customerId, ZONE_A2, sha256("cross-zone")],
      ),
    );
    record(crossZoneOrder, "order cannot bind another storefront delivery zone");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const crossConsent = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_consents
           (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
         VALUES ($1,$2,$3,$4,'privacy',true,'{}')`,
        [A, customerBId, SF_A1, POLICY_PRIVACY],
      ),
    );
    record(crossConsent, "consent cannot bind another business customer");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const crossQuote = await app.query(
      `INSERT INTO commerce_quotes
         (tenant_id,storefront_id,business_id,currency_code,subtotal_minor,delivery_fee_minor,
          total_minor,fulfilment_method,request_fingerprint,expires_at)
       VALUES ($1,$2,$3,'NGN',0,0,0,'collection','cross-quote',now()+interval '30 minutes')
       RETURNING id`,
      [A, SF_A1, BIZ_A],
    );
    const crossQuoteId = crossQuote.rows[0].id;
    const crossQuoteLine = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_quote_lines
           (tenant_id,quote_id,product_id,variant_id,quantity,unit_price_minor,line_total_minor,product_name,variant_name)
         VALUES ($1,$2,$3,$4,1,300000,300000,'Jollof Two','Plate')`,
        [A, crossQuoteId, PRODUCT_A2, VARIANT_A2],
      ),
    );
    record(crossQuoteLine, "quote line cannot use another storefront product");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const converted = await scalar(
      app,
      "SELECT bomi.storefront_convert_quote($1::uuid) AS converted",
      [quoteId],
    );
    record(converted.converted === true, "quote is converted exactly once");
    const secondConversion = await scalar(
      app,
      "SELECT bomi.storefront_convert_quote($1::uuid) AS converted",
      [quoteId],
    );
    record(secondConversion.converted === false, "quote cannot be converted twice");

    await asPublic(app, A, SF_A1);
    const expiredQuote = await app.query(
      `INSERT INTO commerce_quotes
         (tenant_id,storefront_id,business_id,currency_code,subtotal_minor,delivery_fee_minor,
          total_minor,fulfilment_method,request_fingerprint,expires_at)
       VALUES ($1,$2,$3,'NGN',0,0,0,'collection','expired-quote',now()-interval '1 minute')
       RETURNING id`,
      [A, SF_A1, BIZ_A],
    );
    const expiredConversion = await scalar(
      app,
      "SELECT bomi.storefront_convert_quote($1::uuid) AS converted",
      [expiredQuote.rows[0].id],
    );
    record(expiredConversion.converted === false, "expired quote cannot be converted");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const forgedEvent = await rejects(app, () =>
      app.query(
        `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
         VALUES ($1,$2,'forged_status','operator',$3,'{}')`,
        [A, orderId, UA],
      ),
    );
    record(forgedEvent, "public storefront cannot forge an operator order event");
    await finish(app, false);

    await asPublic(app, A, SF_A1);
    const guestVisible = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_orders WHERE public_reference='ORD-ABCDEF123456'",
    );
    record(guestVisible.count === 1, "guest order is readable in its storefront context");
    await finish(app, false);

    await asPublic(app, A, SF_A2);
    const siblingOrders = await scalar(app, "SELECT count(*)::int AS count FROM commerce_orders");
    record(siblingOrders.count === 0, "sibling storefront cannot read the order");
    await finish(app, false);

    await asOperator(app, A, UA);
    const operatorOrders = await scalar(app, "SELECT count(*)::int AS count FROM commerce_orders");
    record(operatorOrders.count === 1, "operator with commerce.order.read sees the order");
    await finish(app, false);

    await asOperator(app, B, UB);
    const crossTenantOrders = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_orders",
    );
    record(crossTenantOrders.count === 0, "operator B cannot read tenant A orders");
    await finish(app, false);

    await admin.query(
      `UPDATE commerce_customer_storefronts SET status='blocked'
        WHERE customer_id=$1::uuid AND storefront_id=$2::uuid`,
      [customerId, SF_A1],
    );
    await asPublic(app, A, SF_A1);
    const blockedCustomer = await scalar(
      app,
      "SELECT status FROM bomi.storefront_guest_customer($1::uuid,'Ada Guest',NULL,'08000000000')",
      [SF_A1],
    );
    record(blockedCustomer.status === "blocked", "storefront-level customer block is enforced");
    await finish(app, false);
    await admin.query(
      `UPDATE commerce_customer_storefronts SET status='active'
        WHERE customer_id=$1::uuid AND storefront_id=$2::uuid`,
      [customerId, SF_A1],
    );

    const durable = await scalar(
      admin,
      "SELECT guest_access_token_hash FROM commerce_orders WHERE id=$1::uuid",
      [orderId],
    );
    record(
      durable.guest_access_token_hash === sha256("guest-token-value-0001"),
      "guest token is stored only as a hash",
    );
  } finally {
    await app.end().catch(() => {});
  }
}

async function verifyRateLimitsAndNonces(admin) {
  const app = new pg.Client({ connectionString: url });
  await app.connect();
  try {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    const first = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('test-bucket',2,60) AS allowed",
    );
    const second = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('test-bucket',2,60) AS allowed",
    );
    const third = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('test-bucket',2,60) AS allowed",
    );
    record(
      first.allowed === true && second.allowed === true && third.allowed === false,
      "fixed-window rate limit allows then denies",
    );
    const isolatedA = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('isolation-a',1,60) AS allowed",
    );
    const isolatedB = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('isolation-b',1,60) AS allowed",
    );
    const isolatedA2 = await scalar(
      app,
      "SELECT bomi.storefront_rate_limit_hit('isolation-a',1,60) AS allowed",
    );
    record(
      isolatedA.allowed === true && isolatedB.allowed === true && isolatedA2.allowed === false,
      "rate-limit buckets are isolated",
    );
    const nonce1 = await scalar(
      app,
      "SELECT bomi.storefront_nonce_accept($1::uuid,'nonce-0123456789abcdef',now()+interval '10 minutes') AS accepted",
      [CREDENTIAL_A1],
    );
    const nonce2 = await scalar(
      app,
      "SELECT bomi.storefront_nonce_accept($1::uuid,'nonce-0123456789abcdef',now()+interval '10 minutes') AS accepted",
      [CREDENTIAL_A1],
    );
    record(nonce1.accepted === true && nonce2.accepted === false, "replayed nonce is rejected");
    await finish(app, true);

    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    const acceptedBeforeFailure = await scalar(
      app,
      "SELECT bomi.storefront_nonce_accept($1::uuid,'nonce-failed-work-001',now()+interval '10 minutes') AS accepted",
      [CREDENTIAL_A1],
    );
    await app.query("COMMIT");
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    const replayedAfterFailure = await scalar(
      app,
      "SELECT bomi.storefront_nonce_accept($1::uuid,'nonce-failed-work-001',now()+interval '10 minutes') AS accepted",
      [CREDENTIAL_A1],
    );
    await app.query("ROLLBACK");
    record(
      acceptedBeforeFailure.accepted === true && replayedAfterFailure.accepted === false,
      "nonce persists when later work fails",
    );

    const counters = await scalar(
      admin,
      "SELECT count(*)::int AS count FROM commerce_rate_limit_counters WHERE bucket_key='test-bucket'",
    );
    record(
      counters.count === 1,
      "rate-limit counters commit independently of the request transaction",
    );
  } finally {
    await app.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
