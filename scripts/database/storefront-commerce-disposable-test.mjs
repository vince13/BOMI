// Workstream G SC-FND disposable verification.
// Creates a local Postgres container, applies the reviewed schema, and proves the
// schema/RLS/credential/quote/order boundaries. It never touches a hosted database.
import { execFileSync, spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
} from "./storefront-commerce-schema.mjs";

const WP1_SCHEMA_FILES = STOREFRONT_COMMERCE_SC_PAY_WP1_FILES;
const INT01_SCHEMA_FILES = STOREFRONT_COMMERCE_SC_PAY_INT01_FILES;
const BL03_SCHEMA_FILES = STOREFRONT_COMMERCE_SCHEMA_FILES.filter(
  (file) =>
    file.includes("0092_multi_business_operating_context") ||
    file.includes("0093_multi_business_scope_and_provisioning") ||
    file.includes("0098_bl_03_business_and_tenant_lifecycle"),
);
const MAIN_SCHEMA_FILES = [
  ...STOREFRONT_COMMERCE_SCHEMA_FILES.filter(
    (file) => !WP1_SCHEMA_FILES.includes(file) && !BL03_SCHEMA_FILES.includes(file),
  ),
  ...WP1_SCHEMA_FILES,
  ...INT01_SCHEMA_FILES,
  ...BL03_SCHEMA_FILES,
];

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
const NOTIFICATION_HASH_SECRET = "disposable-notification-recipient-hash-secret";
const WORKER_LOGIN = "bomi_notification_worker_login";
const NOTIF_CUSTOMER_A = "ca000000-0000-4000-8000-000000000001";
const NOTIF_CUSTOMER_B = "ca000000-0000-4000-8000-000000000002";
const NOTIF_ORDER_A = "cb000000-0000-4000-8000-000000000001";
const NOTIF_REFERENCE = "ORD-A1B2C3D4";
const NOTIF_EMAIL = "notify.customer@example.test";

function keyedRecipientHash(channel, recipient, secret = NOTIFICATION_HASH_SECRET) {
  const normalized =
    channel === "email" ? recipient.trim().toLowerCase() : recipient.trim().replace(/[^0-9]/g, "");
  return createHmac("sha256", secret).update(`${channel}:${normalized}`, "utf8").digest("hex");
}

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
    for (const file of MAIN_SCHEMA_FILES) {
      await admin.query(readFileSync(path.join(root, file), "utf8"));
    }
    record(true, "fresh schema apply", `${MAIN_SCHEMA_FILES.length} files`);
    const preCreatedLogin = await admin.query(
      "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists",
      [WORKER_LOGIN],
    );
    record(
      preCreatedLogin.rows[0]?.exists === false,
      "migration does not create the owner-managed notification worker login role",
    );
    await verify0035To0036UpgradePath(admin);
    await verifyUpgradePath(admin);

    // Owner-created maintenance/worker logins (not created by migrations), used only
    // through SET LOCAL ROLE in the disposable assertions below.
    await admin.query(`CREATE ROLE ${WORKER_LOGIN} LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION`);
    await admin.query(`GRANT bomi_notification_worker TO ${WORKER_LOGIN}`);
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
    await verifyNotificationHardeningState(admin, url, "fresh migration");
    await verifyNotifications(admin, url);
    await verifyNotificationMigrationAdmin(admin);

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
        "apps/server/test/storefront-notifications-http-database.spec.ts",
      ],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          BOMI_STOREFRONT_TEST_URL: url,
          BOMI_STOREFRONT_TEST_APP_URL: appUrl,
          BOMI_STOREFRONT_TEST_WORKER_URL: url.replace(
            "postgres:postgres@",
            `${WORKER_LOGIN}:test@`,
          ),
          NOTIFICATION_RECIPIENT_HASH_SECRET: NOTIFICATION_HASH_SECRET,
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
      row.tenants === 1 && row.businesses === 1 && row.storefronts === 0 && row.permissions === 15,
      "existing 0029 database upgrades additively to 0030+",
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
    permissions.count === 17,
    "seventeen commerce permissions registered",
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


const NOTIFICATION_TABLES = [
  "commerce_notification_settings",
  "commerce_notifications",
  "commerce_notification_attempts",
  "commerce_notification_preferences",
  "commerce_notification_suppressions",
  "commerce_notification_opt_out_tokens",
];

const NOTIFICATION_FUNCTIONS = [
  "commerce_enqueue_notification_intent",
  "notification_mask_recipient",
  "notification_backoff_seconds",
  "notification_emit_audit",
  "notification_operator_assert",
  "notification_legal_opted_out",
  "notification_operator_set_settings",
  "notification_operator_requeue",
  "notification_operator_cancel",
  "notification_operator_set_preference",
  "notification_operator_list_preferences",
  "notification_operator_manage_suppression",
  "storefront_notification_opt_out",
  "notification_reap_expired",
  "notification_claim_due",
  "notification_get_context",
  "notification_register_opt_out_token",
  "notification_authorize_send",
  "notification_record_result",
];

const NOTIFICATION_APP_FUNCTIONS = [
  "commerce_enqueue_notification_intent",
  "notification_operator_set_settings",
  "notification_operator_requeue",
  "notification_operator_cancel",
  "notification_operator_set_preference",
  "notification_operator_list_preferences",
  "notification_operator_manage_suppression",
  "storefront_notification_opt_out",
];

const NOTIFICATION_WORKER_FUNCTIONS = [
  "notification_reap_expired",
  "notification_claim_due",
  "notification_get_context",
  "notification_register_opt_out_token",
  "notification_authorize_send",
  "notification_record_result",
];

function sqlArrayLiteral(values) {
  return `ARRAY[${values.map((value) => `'${value}'`).join(",")}]::text[]`;
}

async function applySchemaFiles(client, files) {
  for (const file of files) {
    await client.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function verify0035To0036UpgradePath(admin) {
  const upgradeDatabase = "bomi_storefront_upgrade_0035";
  const upgradeUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${upgradeDatabase}`;
  await admin.query(`DROP DATABASE IF EXISTS ${upgradeDatabase}`);
  await admin.query(`CREATE DATABASE ${upgradeDatabase}`);
  const upgrade = new pg.Client({ connectionString: upgradeUrl });
  await upgrade.connect();
  try {
    const splitIndex = STOREFRONT_COMMERCE_SCHEMA_FILES.findIndex((file) =>
      file.includes("0035_storefront_media_quarantine_cleanup"),
    );
    if (splitIndex < 1) throw new Error("0035 upgrade split point not found");
    await applySchemaFiles(upgrade, STOREFRONT_COMMERCE_SCHEMA_FILES.slice(0, splitIndex));
    await upgrade.query(
      `INSERT INTO tenants (id, legal_name, status)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Existing 0035 Tenant','active')`,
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
    await upgrade.query(
      `INSERT INTO commerce_storefronts
         (id,tenant_id,business_id,name,slug,status,publication_state,created_by)
       VALUES ('c5000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc',
               'c2000000-0000-4000-8000-000000000001','Existing Store','existing-0035-store',
               'active','published','33333333-3333-4333-8333-333333333333')`,
    );
    const before = await scalar(
      upgrade,
      `SELECT
         (SELECT count(*)::int FROM permissions WHERE code LIKE 'commerce.%') AS permissions,
         (SELECT count(*)::int FROM commerce_storefronts) AS storefronts,
         to_regclass('public.commerce_notifications') IS NULL AS no_notification_table`,
    );
    record(
      before.permissions === 10 && before.storefronts === 1 && before.no_notification_table === true,
      "0035 baseline has 10 commerce permissions, existing data and no notification tables",
    );
    await applySchemaFiles(upgrade, STOREFRONT_COMMERCE_SCHEMA_FILES.slice(splitIndex));
    const after = await scalar(
      upgrade,
      `SELECT
         (SELECT count(*)::int FROM tenants WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc') AS tenants,
         (SELECT count(*)::int FROM businesses WHERE id='c2000000-0000-4000-8000-000000000001') AS businesses,
         (SELECT count(*)::int FROM commerce_storefronts WHERE id='c5000000-0000-4000-8000-000000000001') AS storefronts,
         (SELECT count(*)::int FROM permissions WHERE code LIKE 'commerce.%') AS permissions,
         (SELECT count(*)::int FROM information_schema.tables
           WHERE table_schema='public' AND table_name = ANY($1::text[])) AS notification_tables,
         to_regprocedure('bomi.commerce_enqueue_notification_intent(uuid,uuid,text)') IS NOT NULL AS enqueue_fn,
         (SELECT count(*)::int FROM pg_policies
           WHERE schemaname='public' AND tablename = ANY($1::text[]) AND cmd='SELECT') AS select_policies`,
      [NOTIFICATION_TABLES],
    );
    record(
      after.tenants === 1 &&
        after.businesses === 1 &&
        after.storefronts === 1 &&
        after.permissions === 15 &&
        after.notification_tables === 6 &&
        after.enqueue_fn === true &&
        after.select_policies === 6,
      "existing 0035 database upgrades additively to 0036/006/031 preserving data",
      JSON.stringify(after),
    );
  } finally {
    await upgrade.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${upgradeDatabase}`).catch(() => {});
  }
}

async function verifyNotificationHardeningState(admin, postgresUrl, label) {
  for (const file of [
    "database/migrations/0036_storefront_notifications.sql",
    "database/functions/006_storefront_notifications.sql",
    "database/policies/031_storefront_notifications_rls.sql",
  ]) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }
  record(true, `0036/006/031 rerun is idempotent (${label})`);

  const roles = await admin.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit,
            rolbypassrls, rolreplication
       FROM pg_roles
      WHERE rolname IN ('bomi_notification_owner','bomi_notification_worker','bomi_notification_worker_login')
      ORDER BY rolname`,
  );
  const byName = Object.fromEntries(roles.rows.map((row) => [row.rolname, row]));
  const ownerRole = byName.bomi_notification_owner;
  const workerRole = byName.bomi_notification_worker;
  const loginRole = byName.bomi_notification_worker_login;
  record(
    ownerRole &&
      ownerRole.rolcanlogin === false &&
      ownerRole.rolsuper === false &&
      ownerRole.rolcreatedb === false &&
      ownerRole.rolcreaterole === false &&
      ownerRole.rolinherit === false &&
      ownerRole.rolbypassrls === true &&
      ownerRole.rolreplication === false &&
      workerRole &&
      workerRole.rolcanlogin === false &&
      workerRole.rolsuper === false &&
      workerRole.rolcreatedb === false &&
      workerRole.rolcreaterole === false &&
      workerRole.rolinherit === false &&
      workerRole.rolbypassrls === false &&
      workerRole.rolreplication === false &&
      loginRole &&
      loginRole.rolcanlogin === true &&
      loginRole.rolsuper === false &&
      loginRole.rolcreatedb === false &&
      loginRole.rolcreaterole === false &&
      loginRole.rolinherit === false &&
      loginRole.rolbypassrls === false &&
      loginRole.rolreplication === false,
    `notification role attributes match least privilege (${label})`,
  );
  const memberships = await admin.query(
    `SELECT member_role.rolname AS member, granted_role.rolname AS granted
       FROM pg_auth_members AS m
       JOIN pg_roles AS member_role ON member_role.oid = m.member
       JOIN pg_roles AS granted_role ON granted_role.oid = m.roleid
      WHERE granted_role.rolname IN ('bomi_notification_owner','bomi_notification_worker')`,
  );
  const membershipPairs = memberships.rows.map((row) => `${row.member}->${row.granted}`).sort();
  const expectedMemberships = [`${WORKER_LOGIN}->bomi_notification_worker`].sort();
  record(
    JSON.stringify(membershipPairs) === JSON.stringify(expectedMemberships),
    `notification roles have no application/owner escalation memberships (${label})`,
    membershipPairs.join(","),
  );

  const fnState = await admin.query(
    `SELECT proc.proname, proc.prosecdef,
            proc.proconfig,
            proc.proowner::regrole::text AS owner,
            has_function_privilege('bomi_app', proc.oid, 'EXECUTE') AS app_exec,
            has_function_privilege('bomi_notification_worker', proc.oid, 'EXECUTE') AS worker_exec,
            has_function_privilege('bomi_login', proc.oid, 'EXECUTE') AS login_exec,
            EXISTS (
              SELECT 1 FROM pg_catalog.aclexplode(COALESCE(proc.proacl, pg_catalog.acldefault('f', proc.proowner))) AS acl
               WHERE acl.grantee = 0
            ) AS public_grant
       FROM pg_catalog.pg_proc AS proc
       JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = proc.pronamespace
      WHERE namespace.nspname='bomi' AND proc.proname = ANY($1::text[])
      ORDER BY proc.proname`,
    [NOTIFICATION_FUNCTIONS],
  );
  const appSet = new Set(NOTIFICATION_APP_FUNCTIONS);
  const workerSet = new Set(NOTIFICATION_WORKER_FUNCTIONS);
  const fnCorrect =
    fnState.rows.length === NOTIFICATION_FUNCTIONS.length &&
    fnState.rows.every(
      (row) =>
        row.owner === "bomi_notification_owner" &&
        row.prosecdef === true &&
        Array.isArray(row.proconfig) &&
        row.proconfig.includes("search_path=pg_catalog") &&
        row.public_grant === false &&
        row.login_exec === false &&
        row.app_exec === appSet.has(row.proname) &&
        row.worker_exec === workerSet.has(row.proname) &&
        !(appSet.has(row.proname) && workerSet.has(row.proname)),
    );
  record(fnCorrect, `19 notification functions are owned SECURITY DEFINER with fixed search_path and exact grants (${label})`);

  const tableState = await admin.query(
    `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
            c.relacl::text AS acl,
            has_table_privilege('bomi_app', c.oid, 'SELECT') AS app_select,
            has_table_privilege('bomi_app', c.oid, 'INSERT') AS app_insert,
            has_table_privilege('bomi_app', c.oid, 'UPDATE') AS app_update,
            has_table_privilege('bomi_app', c.oid, 'DELETE') AS app_delete,
            has_table_privilege('bomi_notification_worker', c.oid, 'SELECT') AS worker_select,
            has_table_privilege('bomi_notification_worker', c.oid, 'INSERT') AS worker_insert,
            has_table_privilege('bomi_notification_worker', c.oid, 'UPDATE') AS worker_update,
            has_table_privilege('bomi_notification_worker', c.oid, 'DELETE') AS worker_delete,
            has_table_privilege('bomi_notification_worker_login', c.oid, 'SELECT') AS login_select,
            has_table_privilege('bomi_notification_owner', c.oid, 'SELECT') AS owner_select,
            has_table_privilege('bomi_notification_owner', c.oid, 'INSERT') AS owner_insert,
            has_table_privilege('bomi_notification_owner', c.oid, 'UPDATE') AS owner_update,
            has_table_privilege('bomi_notification_owner', c.oid, 'DELETE') AS owner_delete,
            EXISTS (
              SELECT 1 FROM pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) AS acl
               WHERE acl.grantee = 0
            ) AS public_grant
       FROM pg_catalog.pg_class AS c
       JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname='public' AND c.relname = ANY($1::text[])
      ORDER BY c.relname`,
    [NOTIFICATION_TABLES],
  );
  const tableCorrect =
    tableState.rows.length === 6 &&
    tableState.rows.every(
      (row) =>
        row.relrowsecurity === true &&
        row.relforcerowsecurity === true &&
        row.public_grant === false &&
        row.app_select === true &&
        row.app_insert === false &&
        row.app_update === false &&
        row.app_delete === false &&
        row.worker_select === false &&
        row.worker_insert === false &&
        row.worker_update === false &&
        row.worker_delete === false &&
        row.login_select === false &&
        row.owner_select === true &&
        row.owner_insert === true &&
        row.owner_update === (row.relname !== "commerce_notification_attempts") &&
        row.owner_delete === false,
    );
  record(
    tableCorrect,
    `notification tables are RLS/FORCE RLS, SELECT-only for app, no worker/login table access (${label})`,
    tableCorrect ? "" : JSON.stringify(tableState.rows),
  );

  const policies = await admin.query(
    `SELECT tablename, policyname, cmd, roles, qual
       FROM pg_policies
      WHERE schemaname='public' AND tablename = ANY($1::text[])
      ORDER BY tablename`,
    [NOTIFICATION_TABLES],
  );
  const policiesCorrect =
    policies.rows.length === 6 &&
    policies.rows.every(
      (row) =>
        row.cmd === "SELECT" &&
        (row.roles === "{bomi_app}" ||
          (Array.isArray(row.roles) &&
            row.roles.length === 1 &&
            row.roles[0] === "bomi_app")) &&
        typeof row.qual === "string" &&
        row.qual.includes("commerce.notification.read") &&
        row.qual.includes("is_active_member"),
    );
  record(
    policiesCorrect,
    `one SELECT RLS policy per notification table scoped by permission helper (${label})`,
    policiesCorrect ? "" : JSON.stringify(policies.rows),
  );

  const perms = await admin.query(
    `SELECT id, code FROM permissions
      WHERE code IN ('commerce.notification.read','commerce.notification.operate')
      ORDER BY id`,
  );
  record(
    perms.rows.length === 2 &&
      perms.rows[0].id === "11111111-1111-4111-8111-111111111189" &&
      perms.rows[0].code === "commerce.notification.read" &&
      perms.rows[1].id === "11111111-1111-4111-8111-111111111190" &&
      perms.rows[1].code === "commerce.notification.operate",
    `notification permission seed is exact and idempotent (${label})`,
  );

  const schemaPrivs = await scalar(
    admin,
    `SELECT
       has_schema_privilege('bomi_notification_owner','bomi','USAGE') AS owner_usage,
       has_schema_privilege('bomi_notification_owner','bomi','CREATE') AS owner_create,
       has_schema_privilege('bomi_notification_worker','bomi','USAGE') AS worker_usage,
       has_schema_privilege('bomi_notification_worker','bomi','CREATE') AS worker_create`,
  );
  record(
    schemaPrivs.owner_usage === true &&
      schemaPrivs.owner_create === false &&
      schemaPrivs.worker_usage === true &&
      schemaPrivs.worker_create === false,
    `notification schema privileges are minimal (${label})`,
  );
}

async function verifyNotifications(admin, postgresUrl) {
  const workerUrl = postgresUrl.replace("postgres:postgres@", `${WORKER_LOGIN}:test@`);
  const probeLogin = "bomi_notification_app_probe";
  const app = new pg.Client({ connectionString: postgresUrl });
  const worker = new pg.Client({ connectionString: workerUrl });
  const appProbe = new pg.Client({
    connectionString: postgresUrl.replace("postgres:postgres@", `${probeLogin}:test@`),
  });
  let appConnected = false;
  let workerConnected = false;
  let probeConnected = false;
  const asWorker = async (work) => {
    await worker.query("BEGIN");
    await worker.query("SET LOCAL ROLE bomi_notification_worker");
    try {
      const result = await work();
      await worker.query("COMMIT");
      return result;
    } catch (error) {
      await worker.query("ROLLBACK").catch(() => {});
      throw error;
    }
  };
  try {
    await admin.query(`DROP ROLE IF EXISTS ${probeLogin}`);
    await admin.query(
      `CREATE ROLE ${probeLogin} LOGIN PASSWORD 'test' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION`,
    );
    await admin.query(`GRANT bomi_app TO ${probeLogin}`);
    await app.connect();
    appConnected = true;
    await worker.connect();
    workerConnected = true;
    await appProbe.connect();
    probeConnected = true;

    const adminAllowed = await scalar(
      admin,
      `SELECT
         has_table_privilege('bomi_app','commerce_notifications','INSERT') AS app_insert,
         has_function_privilege('bomi_app','bomi.notification_claim_due(integer,integer)','EXECUTE') AS app_worker_fn,
         has_function_privilege('bomi_notification_worker','bomi.notification_operator_set_settings(uuid,boolean,boolean,boolean)','EXECUTE') AS worker_operator_fn`,
    );
    record(
      adminAllowed.app_insert === false &&
        adminAllowed.app_worker_fn === false &&
        adminAllowed.worker_operator_fn === false,
      "bomi_app has no mutation/worker privileges and worker has no operator privileges",
    );

    // bomi_app session cannot assume the worker role or call worker/table mutations.
    await appProbe.query("BEGIN");
    await appProbe.query("SET LOCAL ROLE bomi_app");
    await appProbe.query("SELECT set_config('bomi.tenant_id',$1,true)", [A]);
    await appProbe.query("SELECT set_config('bomi.storefront_id',$1,true)", [SF_A1]);
    const appSetRoleDenied = await rejects(appProbe, () =>
      appProbe.query("SET LOCAL ROLE bomi_notification_worker"),
    );
    const appWorkerFnDenied = await rejects(appProbe, () =>
      appProbe.query("SELECT * FROM bomi.notification_claim_due(1,120)"),
    );
    const appMutationDenied = await rejects(appProbe, () =>
      appProbe.query("DELETE FROM commerce_notification_settings"),
    );
    await appProbe.query("ROLLBACK");
    record(
      appSetRoleDenied && appWorkerFnDenied && appMutationDenied,
      "bomi_app cannot SET ROLE to worker, call worker functions or mutate notification tables",
    );

    // Direct worker login without SET ROLE cannot execute worker functions or read tables.
    await worker.query("BEGIN");
    const directFnDenied = await rejects(worker, () =>
      worker.query("SELECT * FROM bomi.notification_claim_due(1,120)"),
    );
    const directTableDenied = await rejects(worker, () =>
      worker.query("SELECT count(*) FROM commerce_notifications"),
    );
    await worker.query("ROLLBACK");
    const directSetRole = await rejects(worker, () =>
      asWorker(async () => worker.query("SELECT count(*) FROM commerce_notifications")),
    );
    const workerOperatorDenied = await rejects(worker, () =>
      asWorker(async () =>
        worker.query("SELECT * FROM bomi.notification_operator_set_settings($1::uuid,true,true,false)", [
          SF_A1,
        ]),
      ),
    );
    record(
      directFnDenied && directTableDenied && directSetRole && workerOperatorDenied,
      "worker login requires SET ROLE and even then has no table or operator access",
    );

    // Notification fixture under tenant A / storefront A1.
    await admin.query(
      `INSERT INTO commerce_customers (id,tenant_id,business_id,full_name,email,phone,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'Notification Customer',$4,$5,'guest')`,
      [NOTIF_CUSTOMER_A, A, BIZ_A, NOTIF_EMAIL, "08012345678"],
    );
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id,customer_id,storefront_id,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')`,
      [A, NOTIF_CUSTOMER_A, SF_A1],
    );
    await admin.query(
      `INSERT INTO commerce_customers (id,tenant_id,business_id,full_name,email,phone,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'Tenant B Notification Customer','other@example.test','08099998888','guest')`,
      [NOTIF_CUSTOMER_B, B, BIZ_B],
    );
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id,customer_id,storefront_id,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')`,
      [B, NOTIF_CUSTOMER_B, SF_B1],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id,tenant_id,storefront_id,business_id,branch_id,customer_id,public_reference,status,
          payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,
          fulfilment_method,contact_name,contact_email,contact_phone,
          guest_access_token_hash,guest_access_token_expires_at,idempotency_key,request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,'pending','not_required','NGN',
               0,0,0,'collection','Notification Customer',$8,$9,$10,now()+interval '30 days',
               'notif-order-key-1','notif-order-fingerprint')`,
      [
        NOTIF_ORDER_A,
        A,
        SF_A1,
        BIZ_A,
        BRANCH_A,
        NOTIF_CUSTOMER_A,
        NOTIF_REFERENCE,
        NOTIF_EMAIL,
        "08012345678",
        sha256("notif-guest-token"),
      ],
    );
    await admin.query(
      `INSERT INTO commerce_consents
         (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'privacy',true,'{"source":"fixture"}')`,
      [A, NOTIF_CUSTOMER_A, SF_A1, POLICY_PRIVACY],
    );
    await admin.query(
      `INSERT INTO commerce_consents
         (tenant_id,customer_id,storefront_id,policy_version_id,consent_type,granted,evidence)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'marketing',true,'{"source":"fixture"}')`,
      [A, NOTIF_CUSTOMER_A, SF_A1, POLICY_MARKETING],
    );
    const event1 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'order_placed','customer',$3::uuid,'{}') RETURNING id`,
      [A, NOTIF_ORDER_A, NOTIF_CUSTOMER_A],
    );
    const event1Id = event1.rows[0].id;

    // Default disabled settings: no intent rows and no failure.
    await asPublic(app, A, SF_A1);
    const disabledCount = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'order_placed') AS count",
      [NOTIF_ORDER_A, event1Id],
    );
    await finish(app, false);
    const rowsAfterDisabled = await scalar(
      admin,
      "SELECT count(*)::int AS count FROM commerce_notifications",
    );
    record(
      disabledCount.count === 0 && rowsAfterDisabled.count === 0,
      "disabled notifications create no rows and do not fail order transactions",
    );

    // Invalid enabled setting is rejected; otherwise enable email only.
    await asOperator(app, A, UA);
    const invalidSetting = await rejects(app, () =>
      app.query(
        "SELECT * FROM bomi.notification_operator_set_settings($1::uuid,true,false,false)",
        [SF_A1],
      ),
    );
    await finish(app, false);
    record(invalidSetting, "cannot enable notifications with every channel disabled");

    await asOperator(app, A, UA);
    const settingsRow = await scalar(
      app,
      "SELECT * FROM bomi.notification_operator_set_settings($1::uuid,true,true,false)",
      [SF_A1],
    );
    await finish(app, true);
    const auditSettings = await scalar(
      admin,
      "SELECT count(*)::int AS count FROM audit_events WHERE action='commerce.notification_settings_updated' AND tenant_id=$1::uuid",
      [A],
    );
    record(
      settingsRow.enabled === true &&
        settingsRow.email_enabled === true &&
        settingsRow.sms_enabled === false &&
        auditSettings.count >= 1,
      "operator enables email channel with audit evidence",
    );

    // Enqueue order_placed email intent.
    await asPublic(app, A, SF_A1);
    const enqueued = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'order_placed') AS count",
      [NOTIF_ORDER_A, event1Id],
    );
    await finish(app, true);
    const firstNotification = await scalar(
      admin,
      `SELECT id, status, channel, recipient_masked, template_code, template_version,
              suppressed_reason, customer_id, storefront_id
         FROM commerce_notifications
        WHERE order_id=$1::uuid AND order_event_id=$2::uuid AND channel='email'`,
      [NOTIF_ORDER_A, event1Id],
    );
    const rawLeak = await scalar(
      admin,
      `SELECT count(*)::int AS count FROM commerce_notifications
        WHERE row_to_json(commerce_notifications)::text ILIKE '%notify.customer@example.test%'`,
    );
    record(
      enqueued.count === 1 &&
        firstNotification &&
        firstNotification.status === "queued" &&
        firstNotification.channel === "email" &&
        firstNotification.recipient_masked === "n***@example.test" &&
        firstNotification.template_code === "order_status_email_v1" &&
        firstNotification.template_version === "1" &&
        rawLeak.count === 0,
      "enabled email intent stores only masked recipient and built-in template metadata",
    );

    // Duplicate/conflicting intent raises and rolls back every write in the transaction.
    const event2 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'status_confirmed','customer',$3::uuid,'{}') RETURNING id`,
      [A, NOTIF_ORDER_A, NOTIF_CUSTOMER_A],
    );
    const event2Id = event2.rows[0].id;
    await asPublic(app, A, SF_A1);
    const firstInserted = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'status_confirmed') AS count",
      [NOTIF_ORDER_A, event2Id],
    );
    const duplicateRejected = await rejects(app, () =>
      app.query(
        "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'status_confirmed')",
        [NOTIF_ORDER_A, event2Id],
      ),
    );
    await finish(app, false);
    const event2Rows = await scalar(
      admin,
      "SELECT count(*)::int AS count FROM commerce_notifications WHERE order_event_id=$1::uuid",
      [event2Id],
    );
    record(
      firstInserted.count === 1 && duplicateRejected && event2Rows.count === 0,
      "duplicate/conflicting notification intent raises and rolls back the whole transaction",
    );

    // Unknown/internal event returns 0.
    const internalEvent = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'internal_note','system',NULL,'{}') RETURNING id`,
      [A, NOTIF_ORDER_A],
    );
    await asPublic(app, A, SF_A1);
    const internalCount = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'internal_note') AS count",
      [NOTIF_ORDER_A, internalEvent.rows[0].id],
    );
    await finish(app, false);
    record(internalCount.count === 0, "internal/non-allowlisted events are ignored without failure");

    // Permission, membership and RLS isolation enforcement.
    await admin.query(
      `UPDATE commerce_permission_grants SET status='revoked'
        WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid
          AND permission_id=(SELECT id FROM permissions WHERE code='commerce.notification.read')`,
      [A, UA],
    );
    await asOperator(app, A, UA);
    const readDeniedFn = await rejects(app, () =>
      app.query("SELECT * FROM bomi.notification_operator_list_preferences($1::uuid)", [SF_A1]),
    );
    await finish(app, false);
    await asOperator(app, A, UA);
    const readRowsDenied = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_notifications",
    );
    await finish(app, false);
    await admin.query(
      `UPDATE commerce_permission_grants SET status='active'
        WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid
          AND permission_id=(SELECT id FROM permissions WHERE code='commerce.notification.read')`,
      [A, UA],
    );
    await admin.query(
      `UPDATE commerce_permission_grants SET status='revoked'
        WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid
          AND permission_id=(SELECT id FROM permissions WHERE code='commerce.notification.operate')`,
      [A, UA],
    );
    await asOperator(app, A, UA);
    const operateDeniedFn = await rejects(app, () =>
      app.query(
        "SELECT * FROM bomi.notification_operator_set_settings($1::uuid,true,true,true)",
        [SF_A1],
      ),
    );
    await finish(app, false);
    await admin.query(
      `UPDATE commerce_permission_grants SET status='active'
        WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid
          AND permission_id=(SELECT id FROM permissions WHERE code='commerce.notification.operate')`,
      [A, UA],
    );
    record(
      readDeniedFn && readRowsDenied.count === 0 && operateDeniedFn,
      "notification permission grants gate both RPCs and RLS table reads",
    );

    await asOperator(app, A, UA);
    const ownerVisible = await scalar(app, "SELECT count(*)::int AS count FROM commerce_notifications");
    await finish(app, false);
    await asOperator(app, B, UB);
    const otherTenantVisible = await scalar(
      app,
      "SELECT count(*)::int AS count FROM commerce_notifications",
    );
    await finish(app, false);
    await asPublic(app, A, SF_A1);
    const publicVisible = await scalar(app, "SELECT count(*)::int AS count FROM commerce_notifications");
    await finish(app, false);
    record(
      ownerVisible.count === 1 && otherTenantVisible.count === 0 && publicVisible.count === 0,
      "notification RLS isolates tenant and excludes public/storefront roles",
    );

    // Inactive membership fails closed for operator operations.
    await admin.query(
      `UPDATE tenant_memberships SET status='suspended' WHERE tenant_id=$1::uuid AND user_account_id=$2::uuid`,
      [A, UA],
    );
    await asOperator(app, A, UA);
    const suspendedDenied = await rejects(app, () =>
      app.query("SELECT * FROM bomi.notification_operator_list_preferences($1::uuid)", [SF_A1]),
    );
    await finish(app, false);
    await admin.query(
      `UPDATE tenant_memberships SET status='active' WHERE tenant_id=$1::uuid AND user_account_id=$2::uuid`,
      [A, UA],
    );
    record(suspendedDenied, "suspended tenant membership is denied notification operations");

    // Worker lifecycle for the queued email notification.
    const claim1 = await asWorker(async () => {
      const result = await worker.query("SELECT * FROM bomi.notification_claim_due(20,120)");
      return result.rows;
    });
    const claimed = claim1.find((row) => row.notification_id === firstNotification.id);
    const claimState = await scalar(
      admin,
      "SELECT status, attempt_count, lease_token, lease_expires_at > now() + interval '115 seconds' AS lease_ok FROM commerce_notifications WHERE id=$1::uuid",
      [firstNotification.id],
    );
    const claimAgain = await asWorker(async () => {
      const result = await worker.query("SELECT * FROM bomi.notification_claim_due(20,120)");
      return result.rows.length;
    });
    record(
      claim1.length === 1 &&
        Boolean(claimed) &&
        claimState.status === "processing" &&
        claimState.attempt_count === 1 &&
        claimState.lease_ok === true &&
        claimAgain === 0,
      "worker claim leases due notifications with bounded lease and no double claim",
    );

    const context = await asWorker(async () => {
      const result = await worker.query(
        "SELECT * FROM bomi.notification_get_context($1::uuid,$2::uuid)",
        [firstNotification.id, claimed.lease_token],
      );
      return result.rows[0];
    });
    record(
      context &&
        context.recipient_address === NOTIF_EMAIL &&
        context.recipient_masked === "n***@example.test" &&
        context.order_public_reference === NOTIF_REFERENCE &&
        context.storefront_slug === "store-a-one" &&
        context.template_code === "order_status_email_v1",
      "worker context returns server-derived recipient/order/template metadata only under lease",
    );

    const wrongContext = await rejects(worker, () =>
      asWorker(async () =>
        worker.query("SELECT * FROM bomi.notification_get_context($1::uuid,$2::uuid)", [
          firstNotification.id,
          "00000000-0000-4000-8000-000000000099",
        ]),
      ),
    );
    const badExpiry = await rejects(worker, () =>
      asWorker(async () =>
        worker.query(
          "SELECT bomi.notification_register_opt_out_token($1::uuid,$2::uuid,$3::text,now()+interval '91 days')",
          [firstNotification.id, claimed.lease_token, sha256("too-long-token")],
        ),
      ),
    );
    const badExpiryPast = await rejects(worker, () =>
      asWorker(async () =>
        worker.query(
          "SELECT bomi.notification_register_opt_out_token($1::uuid,$2::uuid,$3::text,now()-interval '1 second')",
          [firstNotification.id, claimed.lease_token, sha256("past-token")],
        ),
      ),
    );
    record(
      wrongContext && badExpiry && badExpiryPast,
      "worker rejects invalid lease and out-of-bounds opt-out token expiry",
    );

    const correctHash = keyedRecipientHash("email", NOTIF_EMAIL);
    const authorized = await asWorker(async () => {
      const result = await worker.query(
        "SELECT * FROM bomi.notification_authorize_send($1::uuid,$2::uuid,$3::text)",
        [firstNotification.id, claimed.lease_token, correctHash],
      );
      return result.rows[0];
    });
    record(
      authorized?.allowed === true && authorized?.reason_code === "allowed",
      "worker authorization allows consented, unsuppressed recipient",
    );

    const optOutTokenRaw = "optout-token-known-1";
    const optOutTokenHash = sha256(optOutTokenRaw);
    const tokenId = await asWorker(async () => {
      const result = await worker.query(
        "SELECT bomi.notification_register_opt_out_token($1::uuid,$2::uuid,$3::text,now()+interval '30 days') AS id",
        [firstNotification.id, claimed.lease_token, optOutTokenHash],
      );
      return result.rows[0].id;
    });
    const recorded = await asWorker(async () => {
      const result = await worker.query(
        "SELECT * FROM bomi.notification_record_result($1::uuid,$2::uuid,'mock_accepted','mock-provider-1',NULL,NULL)",
        [firstNotification.id, claimed.lease_token],
      );
      return result.rows[0];
    });
    const staleRecord = await rejects(worker, () =>
      asWorker(async () =>
        worker.query(
          "SELECT * FROM bomi.notification_record_result($1::uuid,$2::uuid,'mock_accepted','mock-provider-1',NULL,NULL)",
          [firstNotification.id, claimed.lease_token],
        ),
      ),
    );
    const attemptRow = await scalar(
      admin,
      "SELECT outcome, provider_message_id FROM commerce_notification_attempts WHERE notification_id=$1::uuid AND attempt_no=1",
      [firstNotification.id],
    );
    const sentState = await scalar(
      admin,
      `SELECT status, sent_at IS NOT NULL AS sent, provider_message_id,
              (SELECT count(*)::int FROM commerce_notification_opt_out_tokens WHERE id=$2::uuid) AS token_rows
         FROM commerce_notifications WHERE id=$1::uuid`,
      [firstNotification.id, tokenId],
    );
    record(
      recorded?.status === "sent" &&
        staleRecord &&
        attemptRow.outcome === "mock_accepted" &&
        attemptRow.provider_message_id === "mock-provider-1" &&
        sentState.status === "sent" &&
        sentState.sent === true &&
        sentState.token_rows === 1,
      "worker records mock acceptance once, rejects stale lease replay and stores only token hash",
    );

    const rawTokenLeak = await scalar(
      admin,
      `SELECT count(*)::int AS count FROM commerce_notification_opt_out_tokens
        WHERE row_to_json(commerce_notification_opt_out_tokens)::text LIKE '%${optOutTokenRaw}%'`,
    );
    record(rawTokenLeak.count === 0, "raw opt-out token is not persisted");

    // Customer opt-out via storefront context: single-use, storefront-bound, preference+consent.
    await asPublic(app, A, SF_A1);
    const optOutResult = await scalar(
      app,
      "SELECT * FROM bomi.storefront_notification_opt_out($1::text)",
      [optOutTokenHash],
    );
    await finish(app, true);
    await asPublic(app, A, SF_A1);
    const optOutReplay = await scalar(
      app,
      "SELECT * FROM bomi.storefront_notification_opt_out($1::text)",
      [optOutTokenHash],
    );
    await finish(app, false);
    await asPublic(app, A, SF_A2);
    const optOutWrongStorefront = await scalar(
      app,
      "SELECT * FROM bomi.storefront_notification_opt_out($1::text)",
      [optOutTokenHash],
    );
    await finish(app, false);
    await asPublic(app, A, SF_A1);
    const optOutInvalid = await scalar(
      app,
      "SELECT * FROM bomi.storefront_notification_opt_out($1::text)",
      [sha256("unknown-token")],
    );
    await finish(app, false);
    const prefAfter = await scalar(
      admin,
      `SELECT opted_out, source FROM commerce_notification_preferences
        WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid AND customer_id=$3::uuid
          AND channel='email' AND category='order_status'`,
      [A, SF_A1, NOTIF_CUSTOMER_A],
    );
    const privacyLatest = await scalar(
      admin,
      `SELECT granted FROM commerce_consents
        WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid AND customer_id=$3::uuid
          AND consent_type='privacy'
        ORDER BY accepted_at DESC, id DESC LIMIT 1`,
      [A, SF_A1, NOTIF_CUSTOMER_A],
    );
    const marketingStill = await scalar(
      admin,
      `SELECT granted FROM commerce_consents
        WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid AND customer_id=$3::uuid
          AND consent_type='marketing'
        ORDER BY accepted_at DESC, id DESC LIMIT 1`,
      [A, SF_A1, NOTIF_CUSTOMER_A],
    );
    record(
      optOutResult.result === "opted_out" &&
        optOutResult.channel === "email" &&
        optOutReplay.result === "used" &&
        optOutWrongStorefront.result === "invalid" &&
        optOutInvalid.result === "invalid" &&
        prefAfter.opted_out === true &&
        prefAfter.source === "customer_link" &&
        privacyLatest.granted === false &&
        marketingStill.granted === true,
      "opt-out token is single-use, storefront-bound and updates preference/privacy only",
    );

    // Withdrawal suppresses future intent via legal opt-out precedence.
    const event3 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'status_preparing','customer',$3::uuid,'{}') RETURNING id`,
      [A, NOTIF_ORDER_A, NOTIF_CUSTOMER_A],
    );
    await asPublic(app, A, SF_A1);
    const afterOptOutCount = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'status_preparing') AS count",
      [NOTIF_ORDER_A, event3.rows[0].id],
    );
    await finish(app, true);
    const afterOptOutRow = await scalar(
      admin,
      "SELECT status, suppressed_reason FROM commerce_notifications WHERE order_event_id=$1::uuid",
      [event3.rows[0].id],
    );
    record(
      afterOptOutCount.count === 1 &&
        afterOptOutRow.status === "suppressed" &&
        afterOptOutRow.suppressed_reason === "legal_opt_out",
      "legal opt-out suppresses later order-status notifications",
    );

    // Manual suppression workflow + provider suppression at worker authorization.
    await asOperator(app, A, UA);
    const suppressionAdd = await scalar(
      app,
      `SELECT * FROM bomi.notification_operator_manage_suppression(
         $1::uuid,'email',$2::text,'s***@example.test','manual','add',NULL::uuid)`,
      [SF_A1, keyedRecipientHash("email", "suppress@example.test")],
    );
    const suppressionDuplicate = await scalar(
      app,
      `SELECT * FROM bomi.notification_operator_manage_suppression(
         $1::uuid,'email',$2::text,'s***@example.test','manual','add',NULL::uuid)`,
      [SF_A1, keyedRecipientHash("email", "suppress@example.test")],
    );
    await finish(app, true);
    const protectedAdd = await rejects(app, () => {
      return (async () => {
        await asOperator(app, A, UA);
        try {
          await app.query(
            `SELECT * FROM bomi.notification_operator_manage_suppression(
               $1::uuid,'email',$2::text,'s***@example.test','hard_bounce','add',NULL::uuid)`,
            [SF_A1, sha256("bounce-hash")],
          );
        } finally {
          await finish(app, false);
        }
      })();
    });
    record(
      suppressionAdd.id === suppressionDuplicate.id &&
        suppressionAdd.status === "active" &&
        suppressionAdd.reason === "manual" &&
        protectedAdd,
      "operator suppression add is idempotent and cannot forge provider-suppression reasons",
    );

    // Second order/customer for suppression and preference tests.
    const customer2 = "ca000000-0000-4000-8000-000000000003";
    const order2 = "cb000000-0000-4000-8000-000000000002";
    const order2Ref = "ORD-B2C3D4E5";
    await admin.query(
      `INSERT INTO commerce_customers (id,tenant_id,business_id,full_name,email,phone,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'Suppressed Customer','suppress@example.test','08011112222','guest')`,
      [customer2, A, BIZ_A],
    );
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id,customer_id,storefront_id,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')`,
      [A, customer2, SF_A1],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id,tenant_id,storefront_id,business_id,branch_id,customer_id,public_reference,status,
          payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,
          fulfilment_method,contact_name,contact_email,contact_phone,
          guest_access_token_hash,guest_access_token_expires_at,idempotency_key,request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,'pending','not_required','NGN',
               0,0,0,'collection','Suppressed Customer','suppress@example.test','08011112222',$8,
               now()+interval '30 days','notif-order-key-2','notif-order-fingerprint-2')`,
      [order2, A, SF_A1, BIZ_A, BRANCH_A, customer2, order2Ref, sha256("notif-guest-token-2")],
    );
    const event4 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'order_placed','customer',$3::uuid,'{}') RETURNING id`,
      [A, order2, customer2],
    );
    const event4Id = event4.rows[0].id;
    await asPublic(app, A, SF_A1);
    const enqueue2 = await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'order_placed') AS count",
      [order2, event4Id],
    );
    await finish(app, true);
    const claim2 = await asWorker(async () => {
      const result = await worker.query("SELECT * FROM bomi.notification_claim_due(20,120)");
      return result.rows.find((row) => row.notification_id !== firstNotification.id) ?? result.rows[0];
    });
    const suppressedAuth = await asWorker(async () => {
      const result = await worker.query(
        "SELECT * FROM bomi.notification_authorize_send($1::uuid,$2::uuid,$3::text)",
        [claim2.notification_id, claim2.lease_token, keyedRecipientHash("email", "suppress@example.test")],
      );
      return result.rows[0];
    });
    const suppressedRow = await scalar(
      admin,
      "SELECT status, suppressed_reason FROM commerce_notifications WHERE id=$1::uuid",
      [claim2.notification_id],
    );
    const suppressedAttempt = await scalar(
      admin,
      "SELECT outcome, error_code FROM commerce_notification_attempts WHERE notification_id=$1::uuid",
      [claim2.notification_id],
    );
    record(
      enqueue2.count === 1 &&
        suppressedAuth?.allowed === false &&
        suppressedAuth?.reason_code === "provider_suppression" &&
        suppressedRow.status === "suppressed" &&
        suppressedRow.suppressed_reason === "provider_suppression" &&
        suppressedAttempt.outcome === "suppressed",
      "worker suppression blocks send, marks suppressed and records safe attempt reason",
    );

    // Operator requeue/cancel eligibility and cap.
    const customer3 = "ca000000-0000-4000-8000-000000000004";
    const order3 = "cb000000-0000-4000-8000-000000000003";
    await admin.query(
      `INSERT INTO commerce_customers (id,tenant_id,business_id,full_name,email,phone,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'Lifecycle Customer','lifecycle@example.test','08033334444','guest')`,
      [customer3, A, BIZ_A],
    );
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id,customer_id,storefront_id,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')`,
      [A, customer3, SF_A1],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id,tenant_id,storefront_id,business_id,branch_id,customer_id,public_reference,status,
          payment_status,currency_code,subtotal_minor,delivery_fee_minor,total_minor,
          fulfilment_method,contact_name,contact_email,contact_phone,
          guest_access_token_hash,guest_access_token_expires_at,idempotency_key,request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'ORD-C3D4E5F6','pending','not_required','NGN',
               0,0,0,'collection','Lifecycle Customer','lifecycle@example.test','08033334444',$7,
               now()+interval '30 days','notif-order-key-3','notif-order-fingerprint-3')`,
      [order3, A, SF_A1, BIZ_A, BRANCH_A, customer3, sha256("notif-guest-token-3")],
    );
    const event5 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'order_placed','customer',$3::uuid,'{}') RETURNING id`,
      [A, order3, customer3],
    );
    await asPublic(app, A, SF_A1);
    await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'order_placed')",
      [order3, event5.rows[0].id],
    );
    await finish(app, true);
    const claim3 = await asWorker(async () => {
      const result = await worker.query("SELECT * FROM bomi.notification_claim_due(20,120)");
      return result.rows.find((row) => row.notification_id !== firstNotification.id && row.notification_id !== claim2.notification_id);
    });
    await asWorker(async () =>
      worker.query(
        "SELECT * FROM bomi.notification_authorize_send($1::uuid,$2::uuid,$3::text)",
        [claim3.notification_id, claim3.lease_token, keyedRecipientHash("email", "lifecycle@example.test")],
      ),
    );
    await asWorker(async () =>
      worker.query(
        "SELECT * FROM bomi.notification_record_result($1::uuid,$2::uuid,'mock_permanent_failure','mock-perm-1','mock_permanent_failure',NULL)",
        [claim3.notification_id, claim3.lease_token],
      ),
    );
    await asOperator(app, A, UA);
    const requeued = await scalar(
      app,
      "SELECT * FROM bomi.notification_operator_requeue($1::uuid)",
      [claim3.notification_id],
    );
    await finish(app, true);
    const requeueNonEligible = await rejects(app, () => {
      return (async () => {
        await asOperator(app, A, UA);
        try {
          await app.query("SELECT * FROM bomi.notification_operator_requeue($1::uuid)", [
            claim3.notification_id,
          ]);
        } finally {
          await finish(app, false);
        }
      })();
    });
    await asOperator(app, A, UA);
    const cancelled = await scalar(
      app,
      "SELECT * FROM bomi.notification_operator_cancel($1::uuid)",
      [claim3.notification_id],
    );
    await finish(app, true);
    const cancelSentOrReplayed = await rejects(app, () => {
      return (async () => {
        await asOperator(app, A, UA);
        try {
          await app.query("SELECT * FROM bomi.notification_operator_cancel($1::uuid)", [
            firstNotification.id,
          ]);
        } finally {
          await finish(app, false);
        }
      })();
    });
    let requeueCapReached = false;
    for (const nextStatus of ["dead_letter", "failed"]) {
      await admin.query(
        "UPDATE commerce_notifications SET status=$2 WHERE id=$1::uuid",
        [claim3.notification_id, nextStatus],
      );
      await asOperator(app, A, UA);
      await scalar(app, "SELECT * FROM bomi.notification_operator_requeue($1::uuid)", [
        claim3.notification_id,
      ]);
      await finish(app, true);
    }
    await admin.query("UPDATE commerce_notifications SET status='failed' WHERE id=$1::uuid", [
      claim3.notification_id,
    ]);
    const overCap = await rejects(app, () => {
      return (async () => {
        await asOperator(app, A, UA);
        try {
          await app.query("SELECT * FROM bomi.notification_operator_requeue($1::uuid)", [
            claim3.notification_id,
          ]);
        } finally {
          await finish(app, false);
        }
      })();
    });
    await admin.query(
      "UPDATE commerce_notifications SET status='failed' WHERE id=$1::uuid",
      [claim3.notification_id],
    );
    const afterCap = await rejects(app, () => {
      return (async () => {
        await asOperator(app, A, UA);
        try {
          await app.query("SELECT * FROM bomi.notification_operator_requeue($1::uuid)", [
            claim3.notification_id,
          ]);
        } finally {
          await finish(app, false);
        }
      })();
    });
    requeueCapReached = overCap && afterCap;
    const cancelledRow = await scalar(
      admin,
      "SELECT status, requeue_count, cancelled_at IS NOT NULL AS cancelled FROM commerce_notifications WHERE id=$1::uuid",
      [claim3.notification_id],
    );
    record(
      requeued.status === "retry_scheduled" &&
        requeueNonEligible &&
        cancelled.status === "cancelled" &&
        cancelSentOrReplayed &&
        requeueCapReached &&
        cancelledRow.status === "failed" &&
        cancelledRow.requeue_count === 3,
      "operator requeue/cancel enforce status eligibility and requeue cap 3",
    );

    // Reaper transitions expired leases, including exhausted attempts.
    const event6 = await admin.query(
      `INSERT INTO commerce_order_events (tenant_id,order_id,event_type,actor_type,actor_id,payload)
       VALUES ($1::uuid,$2::uuid,'status_confirmed','customer',$3::uuid,'{}') RETURNING id`,
      [A, order3, customer3],
    );
    await asPublic(app, A, SF_A1);
    await scalar(
      app,
      "SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,'status_confirmed')",
      [order3, event6.rows[0].id],
    );
    await finish(app, true);
    const claim4 = await asWorker(async () => {
      const result = await worker.query("SELECT * FROM bomi.notification_claim_due(20,120)");
      return result.rows.find((row) => row.notification_id !== firstNotification.id && row.notification_id !== claim2.notification_id);
    });
    await admin.query(
      "UPDATE commerce_notifications SET lease_expires_at=now()-interval '1 second' WHERE id=$1::uuid",
      [claim4.notification_id],
    );
    const reaped = await asWorker(async () => {
      const result = await worker.query("SELECT bomi.notification_reap_expired(20) AS count");
      return result.rows[0].count;
    });
    const reapedRow = await scalar(
      admin,
      "SELECT status, next_attempt_at <= now() + interval '2 seconds' AS due_now FROM commerce_notifications WHERE id=$1::uuid",
      [claim4.notification_id],
    );
    const reapedAttempt = await scalar(
      admin,
      "SELECT outcome, error_code FROM commerce_notification_attempts WHERE notification_id=$1::uuid AND outcome='lease_expired'",
      [claim4.notification_id],
    );
    const boundsRejected = await rejects(worker, () =>
      asWorker(async () => worker.query("SELECT * FROM bomi.notification_claim_due(20,59)")),
    ) &&
      (await rejects(worker, () =>
        asWorker(async () => worker.query("SELECT * FROM bomi.notification_claim_due(101,120)")),
      )) &&
      (await rejects(worker, () =>
        asWorker(async () => worker.query("SELECT bomi.notification_reap_expired(0)")),
      ));
    record(
      reaped === 1 &&
        reapedRow.status === "retry_scheduled" &&
        reapedRow.due_now === true &&
        reapedAttempt?.outcome === "lease_expired" &&
        reapedAttempt?.error_code === "lease_expired" &&
        boundsRejected,
      "worker reaper recovers expired lease with safe attempt evidence and bounds validation",
    );

    const tokenAudit = await scalar(
      admin,
      `SELECT count(*)::int AS count FROM audit_events
        WHERE action IN (
          'commerce.notification_settings_updated',
          'commerce.notification_requeued',
          'commerce.notification_cancelled',
          'commerce.notification_suppression_added',
          'commerce.notification_result_recorded',
          'commerce.notification_opt_out_completed'
        ) AND tenant_id=$1::uuid`,
      [A],
    );
    record(tokenAudit.count >= 6, "notification lifecycle emits audit events");
  } finally {
    if (appConnected) await app.end().catch(() => {});
    if (workerConnected) await worker.end().catch(() => {});
    if (probeConnected) await appProbe.end().catch(() => {});
    await admin.query(`DROP ROLE IF EXISTS ${probeLogin}`).catch(() => {});
  }
}

async function verifyNotificationMigrationAdmin(admin) {
  const adminRole = "bomi_notification_migration_admin";
  const freshDatabase = "bomi_notification_acl_test";
  let migrationAdmin;
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${freshDatabase}`);
    await admin.query(`DROP ROLE IF EXISTS ${adminRole}`);
    await admin.query(
      `CREATE ROLE ${adminRole} LOGIN PASSWORD 'test'
         NOSUPERUSER NOCREATEDB CREATEROLE NOINHERIT BYPASSRLS NOREPLICATION`,
    );
    await admin.query(`CREATE DATABASE ${freshDatabase} OWNER ${adminRole}`);
    const baseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${freshDatabase}`;
    const fresh = new pg.Client({ connectionString: baseUrl });
    await fresh.connect();
    try {
      // Apply all pre-notification schema files inside the new database.
      const notificationStart = STOREFRONT_COMMERCE_SCHEMA_FILES.indexOf(
        "database/migrations/0036_storefront_notifications.sql",
      );
      if (notificationStart < 1) {
        throw new Error("0036 notification migration start point not found");
      }
      for (const file of STOREFRONT_COMMERCE_SCHEMA_FILES.slice(0, notificationStart)) {
        await fresh.query(readFileSync(path.join(root, file), "utf8"));
      }
      await fresh.query(
        `GRANT bomi_notification_owner TO ${adminRole} WITH ADMIN OPTION, INHERIT TRUE, SET TRUE`,
      );
      await fresh.query(
        `GRANT bomi_notification_worker TO ${adminRole} WITH ADMIN OPTION, INHERIT TRUE, SET TRUE`,
      );
      await fresh.query(`GRANT SELECT, INSERT ON public.permissions TO ${adminRole}`);
      await fresh.query(`GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES ON ALL TABLES IN SCHEMA public TO ${adminRole}`);
      await fresh.query(`ALTER SCHEMA bomi OWNER TO ${adminRole}`);
      await fresh.query(`ALTER SCHEMA public OWNER TO ${adminRole}`);
    } finally {
      await fresh.end().catch(() => {});
    }

    const adminUrl = baseUrl.replace("postgres:postgres@", `${adminRole}:test@`);
    migrationAdmin = new pg.Client({ connectionString: adminUrl });
    await migrationAdmin.connect();
    const identity = await scalar(
      migrationAdmin,
      "SELECT current_user AS role, rolsuper, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname=current_user",
    );
    record(
      identity.role === adminRole &&
        identity.rolsuper === false &&
        identity.rolcreaterole === true &&
        identity.rolbypassrls === true,
      "non-superuser notification migration admin has CREATEROLE+BYPASSRLS",
    );
    for (const file of [
      "database/migrations/0036_storefront_notifications.sql",
      "database/functions/006_storefront_notifications.sql",
      "database/policies/031_storefront_notifications_rls.sql",
    ]) {
      await migrationAdmin.query(readFileSync(path.join(root, file), "utf8"));
    }
    const state = await scalar(
      migrationAdmin,
      `SELECT
         (SELECT count(*)::int FROM permissions WHERE code LIKE 'commerce.notification.%') AS permissions,
         (SELECT count(*)::int FROM pg_proc proc
            JOIN pg_namespace n ON n.oid=proc.pronamespace
           WHERE n.nspname='bomi' AND proc.proname = ANY($1::text[])
             AND proc.proowner::regrole::text='bomi_notification_owner'
             AND proc.prosecdef=true) AS owner_functions,
         has_function_privilege('bomi_app','bomi.commerce_enqueue_notification_intent(uuid,uuid,text)','EXECUTE') AS app_enqueue,
         has_function_privilege('bomi_notification_worker','bomi.notification_claim_due(integer,integer)','EXECUTE') AS worker_claim,
         has_function_privilege('bomi_login','bomi.commerce_enqueue_notification_intent(uuid,uuid,text)','EXECUTE') AS login_enqueue`,
      [NOTIFICATION_FUNCTIONS],
    );
    record(
      state.permissions === 2 &&
        state.owner_functions === NOTIFICATION_FUNCTIONS.length &&
        state.app_enqueue === true &&
        state.worker_claim === true &&
        state.login_enqueue === false,
      "non-superuser migration admin applies 0036/006/031 and transfers function ownership",
    );

    // Legacy ACL reconciliation on rerun as non-superuser admin.
    const freshSuperUrl = baseUrl;
    const superFresh = new pg.Client({ connectionString: freshSuperUrl });
    await superFresh.connect();
    try {
      await superFresh.query(
        "GRANT EXECUTE ON FUNCTION bomi.commerce_enqueue_notification_intent(uuid,uuid,text) TO bomi_login",
      );
      await superFresh.query(
        "GRANT EXECUTE ON FUNCTION bomi.notification_claim_due(integer,integer) TO bomi_app",
      );
    } finally {
      await superFresh.end().catch(() => {});
    }
    for (const file of [
      "database/functions/006_storefront_notifications.sql",
      "database/policies/031_storefront_notifications_rls.sql",
    ]) {
      await migrationAdmin.query(readFileSync(path.join(root, file), "utf8"));
    }
    const reconciled = await scalar(
      migrationAdmin,
      `SELECT
         has_function_privilege('bomi_login','bomi.commerce_enqueue_notification_intent(uuid,uuid,text)','EXECUTE') AS login_enqueue,
         has_function_privilege('bomi_app','bomi.notification_claim_due(integer,integer)','EXECUTE') AS app_claim,
         has_function_privilege('bomi_app','bomi.commerce_enqueue_notification_intent(uuid,uuid,text)','EXECUTE') AS app_enqueue,
         has_function_privilege('bomi_notification_worker','bomi.notification_claim_due(integer,integer)','EXECUTE') AS worker_claim,
         (SELECT proc.proowner::regrole::text FROM pg_proc proc
           WHERE proc.oid='bomi.notification_claim_due(integer,integer)'::regprocedure) AS claim_owner`,
    );
    record(
      reconciled.login_enqueue === false &&
        reconciled.app_claim === false &&
        reconciled.app_enqueue === true &&
        reconciled.worker_claim === true &&
        reconciled.claim_owner === "bomi_notification_owner",
      "non-superuser admin rerun reconciles legacy ACL grants while preserving owner",
    );
  } finally {
    await migrationAdmin?.end().catch(() => {});
    await admin.query(`DROP DATABASE IF EXISTS ${freshDatabase}`).catch(() => {});
    await admin.query(`REVOKE bomi_notification_owner FROM ${adminRole}`).catch(() => {});
    await admin.query(`REVOKE bomi_notification_worker FROM ${adminRole}`).catch(() => {});
    await admin.query(`DROP ROLE IF EXISTS ${adminRole}`).catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
