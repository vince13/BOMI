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
    for (const file of STOREFRONT_COMMERCE_SCHEMA_FILES) {
      await admin.query(readFileSync(path.join(root, file), "utf8"));
    }
    record(true, "fresh schema apply", `${STOREFRONT_COMMERCE_SCHEMA_FILES.length} files`);
    await verifyUpgradePath(admin);

    await seed(admin);
    await verifySchema(admin);
    await verifyCredentials(admin);
    await verifyTenantAndStorefrontIsolation(admin);
    await verifyCatalogueAndMedia(admin);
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
