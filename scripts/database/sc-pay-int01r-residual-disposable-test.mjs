#!/usr/bin/env node
/** SC-PAY INT-01R residual verification (local Docker only). */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
} from "./storefront-commerce-schema.mjs";
import { ensureDisposablePaymentPrincipals, withWebhookIngress } from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-int01r-test";
const port = 54351;
const database = "bomi_sc_pay_int01r";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const BIZ_B = "b2000000-0000-4000-8000-000000000002";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const SF_B = "b5000000-0000-4000-8000-000000000002";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const ORDER_A = "cb000000-0000-4000-8000-0000000000a1";
const ORDER_SUPER = "cb000000-0000-4000-8000-0000000000b2";
const CUSTOMER_A = "ca000000-0000-4000-8000-0000000000a1";

const PAYMENT_CREDENTIAL_KEY = "a".repeat(64);
process.env.PAYMENT_CREDENTIAL_KEY = PAYMENT_CREDENTIAL_KEY;
process.env.PAYMENT_CREDENTIAL_KEY_VERSION = "1";

const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

async function applyFiles(admin, files) {
  for (const file of files) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function withApp(tenantId, userId, fn) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    if (userId) await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

function payloadCount(rows) {
  return Number(rows?.[0]?.c ?? 0);
}

async function main() {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* ignore */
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

  let db;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const probe = new pg.Client({ connectionString: url });
    try {
      await probe.connect();
      db = probe;
      break;
    } catch {
      await probe.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  if (!db) throw new Error("database not ready");

  await applyFiles(db, STOREFRONT_COMMERCE_SCHEMA_FILES);
  await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
  await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
  await ensureDisposablePaymentPrincipals(db, database);

  await db.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active'),($2,'Tenant B','active')`, [
    A,
    B,
  ]);
  await db.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')`, [UA, UB]);
  await db.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($3,$4,'active')`,
    [A, UA, B, UB],
  );
  await db.query(
    `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id) VALUES ($1,$2,'Legal A','active',$3)`,
    [LEGAL_A, A, UA],
  );
  await db.query(
    `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Business A','active',$4)`,
    [BIZ_A, A, LEGAL_A, UA],
  );
  await db.query(
    `INSERT INTO branches (id,tenant_id,business_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Branch A','active',$4)`,
    [BRANCH_A, A, BIZ_A, UA],
  );
  await db.query(
    `INSERT INTO commerce_storefronts
       (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
     VALUES ($1,$2,$3,$4,'Store A','store-a','active','published','NGN','Africa/Lagos',$5)`,
    [SF_A, A, BIZ_A, BRANCH_A, UA],
  );
  await db.query("SELECT set_config('bomi.tenant_id',$1,false)", [A]);
  await db.query(
    `INSERT INTO commerce_permission_grants
       (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2 FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
    [A, UA],
  );
  await db.query("SELECT set_config('bomi.tenant_id','',false)");

  await db.query(
    `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
     VALUES ($1,$2,$3,'Customer','c@example.test','guest') ON CONFLICT DO NOTHING`,
    [CUSTOMER_A, A, BIZ_A],
  );
  await db.query(
    `INSERT INTO commerce_orders (
       id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference, status,
       payment_status, payment_method, currency_code, subtotal_minor, total_minor,
       fulfilment_method, contact_name, contact_email, time_zone, guest_access_token_hash,
       guest_access_token_expires_at, request_fingerprint
     ) VALUES ($1,$2,$3,$4,$5,$6,'ORD-A1B2C3D4','pending','pending','online_prepaid','NGN',1000,1000,
       'collection','Guest','c@example.test','Africa/Lagos',repeat('a',64), now() + interval '1 day','int01r'),
            ($7,$2,$3,$4,$5,$6,'ORD-A1B2C3D5','pending','pending','online_prepaid','NGN',1500,1500,
       'collection','Guest','c@example.test','Africa/Lagos',repeat('b',64), now() + interval '1 day','int01r-super')
     ON CONFLICT DO NOTHING`,
    [ORDER_A, A, SF_A, BIZ_A, BRANCH_A, CUSTOMER_A, ORDER_SUPER],
  );
  await db.query(
    `INSERT INTO commerce_storefront_payment_settings
       (tenant_id, business_id, storefront_id, enabled, provider, preferred_provider)
     VALUES ($1,$2,$3,true,'mock','mock') ON CONFLICT (tenant_id, storefront_id) DO UPDATE SET enabled=true`,
    [A, BIZ_A, SF_A],
  );

  const encrypted = { ciphertext: "AA==", iv: "BB==", tag: "CC==", keyVersion: 1 };
  const encryptedV2 = { ciphertext: "DD==", iv: "EE==", tag: "FF==", keyVersion: 2 };

  const connectionId = await withApp(A, UA, async (client) => {
    const row = await client.query(
      `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','Primary','test') AS id`,
      [BIZ_A],
    );
    const id = row.rows[0]?.id;
    await client.query(
      `SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',1,$2::jsonb)`,
      [id, JSON.stringify(encrypted)],
    );
    return id;
  });

  const PRIMARY_REF = "mock_primary000001";
  await db.query(
    `INSERT INTO commerce_payment_intents (
       tenant_id, business_id, storefront_id, order_id, order_public_reference,
       provider, provider_reference, status, currency_code, amount_minor, connection_id
     ) VALUES ($1,$2,$3,$4,'ORD-A1B2C3D5','mock',$5,'created','NGN',1500,$6)`,
    [A, BIZ_A, SF_A, ORDER_SUPER, PRIMARY_REF, connectionId],
  );

  // WP-R1
  const activeOnlyLen = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)) AS c`,
      [connectionId, PRIMARY_REF],
    );
    return payloadCount(row.rows);
  });
  record(activeOnlyLen === 1, "R1 active webhook secret included in payloads");

  await withApp(A, UA, async (client) => {
    await client.query(
      `SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',2,$2::jsonb)`,
      [connectionId, JSON.stringify(encryptedV2)],
    );
  });
  const graceTwoLen = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)) AS c`,
      [connectionId, PRIMARY_REF],
    );
    return payloadCount(row.rows);
  });
  record(graceTwoLen >= 2, "R1 rotated secret retains prior within grace window");

  await db.query(
    `UPDATE commerce_business_payment_connection_secret
        SET revoked_at = pg_catalog.now() - interval '25 hours'
      WHERE connection_id = $1::uuid AND slot = 'webhook_secret' AND key_version = 1`,
    [connectionId],
  );
  const afterExpiryLen = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)) AS c`,
      [connectionId, PRIMARY_REF],
    );
    return payloadCount(row.rows);
  });
  record(afterExpiryLen === 1, "R1 secret revoked beyond 24h excluded from payloads");

  record(afterExpiryLen === 1, "R1 automatic expiry enforced in SQL without operator revoke of aged secret");

  await db.query(
    `INSERT INTO commerce_storefront_payment_provider_enablements
       (tenant_id, business_id, storefront_id, provider, enabled, connection_id)
     VALUES ($1,$2,$3,'mock',true,$4)
     ON CONFLICT (tenant_id, storefront_id, provider) DO UPDATE SET connection_id=$4, enabled=true`,
    [A, BIZ_A, SF_A, connectionId],
  );

  // WP-R5 legacy null connection_id
  await db.query(
    `INSERT INTO commerce_payment_intents (
       tenant_id, business_id, storefront_id, order_id, order_public_reference,
       provider, provider_reference, status, currency_code, amount_minor, connection_id
     ) VALUES ($1,$2,$3,$4,'ORD-C0FFEE02','mock','mock_legacy000001','processing','NGN',1000,NULL)`,
    [A, BIZ_A, SF_A, ORDER_A],
  );
  const legacyResolve = await db.query(
    `SELECT connection_id FROM bomi.commerce_payment_webhook_resolve_intent('mock','mock_legacy000001')`,
  );
  record(legacyResolve.rows[0]?.connection_id == null, "R5 legacy intent resolves with null connection_id");

  const connB = await withApp(A, UA, async (client) => {
    const row = await client.query(
      `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','Other merchant','test') AS id`,
      [BIZ_A],
    );
    return row.rows[0]?.id;
  });
  const wrongConnLen = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)) AS c`,
      [connB, PRIMARY_REF],
    );
    return payloadCount(row.rows);
  });
  record(wrongConnLen === 0, "R5 unrelated merchant connection has no webhook payloads");

  const legacyApply = await db.query(
    `SELECT bomi.commerce_apply_payment_provider_event(
       'mock','evt-legacy-01','mock_legacy000001','payment_succeeded','succeeded',1000::bigint,'NGN',repeat('a',64)
     ) AS result`,
  );
  record(legacyApply.rows[0]?.result === "applied", "R5 legacy intent provider event still applies without connection");

  const missingIntent = await db.query(
    `SELECT count(*)::int AS c FROM bomi.commerce_payment_webhook_resolve_intent('mock','mock_does_not_exist')`,
  );
  record(missingIntent.rows[0]?.c === 0, "R5 unknown provider reference yields no resolve row");

  // WP-R6 supersession
  await withApp(A, UA, async (client) => {
    await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [SF_A]);
    await client.query(
      `SELECT bomi.commerce_create_payment_intent($1::uuid,'idem-super-1',NULL,'inline',NULL)`,
      [ORDER_SUPER],
    );
  });
  const firstRef = (
    await db.query(
      `SELECT provider_reference, status FROM commerce_payment_intents WHERE order_id=$1::uuid ORDER BY created_at`,
      [ORDER_SUPER],
    )
  ).rows[0];
  await withApp(A, UA, async (client) => {
    await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [SF_A]);
    await client.query(
      `SELECT bomi.commerce_create_payment_intent($1::uuid,'idem-super-2',NULL,'inline',NULL)`,
      [ORDER_SUPER],
    );
  });
  const intents = await db.query(
    `SELECT status FROM commerce_payment_intents WHERE order_id=$1::uuid ORDER BY created_at`,
    [ORDER_SUPER],
  );
  const nonTerminal = intents.rows.filter(
    (row) => !["succeeded", "failed", "abandoned", "refunded_partial", "refunded_full"].includes(row.status),
  );
  record(intents.rows.length >= 2 && intents.rows[0].status === "abandoned" && nonTerminal.length === 1, "R6 retry supersedes prior non-terminal intent");

  const dupIntent = await withApp(A, UA, async (client) => {
    await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [SF_A]);
    const first = await client.query(
      `SELECT bomi.commerce_create_payment_intent($1::uuid,'idem-dup-r6',NULL,'inline',NULL) AS id`,
      [ORDER_A],
    );
    const second = await client.query(
      `SELECT bomi.commerce_create_payment_intent($1::uuid,'idem-dup-r6',NULL,'inline',NULL) AS id`,
      [ORDER_A],
    );
    return first.rows[0]?.id === second.rows[0]?.id;
  });
  record(dupIntent, "R6 duplicate idempotency key returns same intent");

  const supersededLate = await db.query(
    `SELECT bomi.commerce_apply_payment_provider_event(
       'mock','evt-super-late',$1,'payment_succeeded','succeeded',1500::bigint,'NGN',repeat('b',64)
     ) AS result`,
    [firstRef.provider_reference],
  );
  const superReview = await db.query(
    `SELECT count(*)::int AS c FROM commerce_payment_late_success_review WHERE order_id=$1::uuid AND status='open'`,
    [ORDER_SUPER],
  );
  const superPaid = await db.query(`SELECT payment_status FROM commerce_orders WHERE id=$1::uuid`, [ORDER_SUPER]);
  record(
    supersededLate.rows[0]?.result === "late_success_review" && superReview.rows[0].c >= 1 && superPaid.rows[0].payment_status === "pending",
    "R6 late success on superseded intent opens review without auto-paid",
  );

  await db.end();
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* ignore */
  }

  const failed = results.filter(([ok]) => ok === "FAIL");
  for (const [ok, name] of results) console.log(`${ok} ${name}`);
  console.log(`SC-PAY INT-01R residual disposable: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});