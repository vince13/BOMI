#!/usr/bin/env node
/** SC-PAY INT-01 connection + webhook routing disposable tests (local container only). */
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
import {
  appPoolUrl,
  ensureDisposablePaymentPrincipals,
  withWebhookIngress,
} from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-conn-test";
const port = 54350;
const database = "bomi_sc_pay_conn";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;
const appUrl = appPoolUrl(url);

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UA = "11111111-1111-4111-8111-111111111111";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const ORDER_A = "cb000000-0000-4000-8000-0000000000a1";
const CUSTOMER_A = "ca000000-0000-4000-8000-0000000000a1";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UB = "22222222-2222-4222-8222-222222222222";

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
  const client = new pg.Client({ connectionString: appUrl });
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

  await db.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active')`, [A]);
  await db.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active')`, [UA]);
  await db.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active')`,
    [A, UA],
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
     SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
       FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
    [A, UA],
  );
  await db.query("SELECT set_config('bomi.tenant_id','',false)");
  await db.query(
    `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
     VALUES ($1,$2,$3,'Conn Customer','conn@example.test','guest') ON CONFLICT DO NOTHING`,
    [CUSTOMER_A, A, BIZ_A],
  );
  await db.query(
    `INSERT INTO commerce_orders (
       id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference, status,
       payment_status, payment_method, currency_code, subtotal_minor, total_minor,
       fulfilment_method, contact_name, contact_email, time_zone, guest_access_token_hash, guest_access_token_expires_at, request_fingerprint
     ) VALUES (
       $1,$2,$3,$4,$6,$5,'ORD-A1B2C3D4','pending','not_required','online_prepaid','NGN',1000,1000,
       'collection','Guest','conn@example.test','Africa/Lagos',
       'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', now() + interval '7 days','conn-test'
     ) ON CONFLICT DO NOTHING`,
    [ORDER_A, A, SF_A, BIZ_A, CUSTOMER_A, BRANCH_A],
  );

  const secretSelect = await withApp(A, UA, async (client) => {
    try {
      await client.query(`SELECT count(*) FROM commerce_business_payment_connection_secret`);
      return true;
    } catch {
      return false;
    }
  });
  record(secretSelect === false, "connection secrets table blocked for bomi_app SELECT");

  const encrypted = {
    ciphertext: "AA==",
    iv: "BB==",
    tag: "CC==",
    keyVersion: 1,
  };

  let connectionId;
  await withApp(A, UA, async (client) => {
    const created = await client.query(
      `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','Mock conn','test') AS id`,
      [BIZ_A],
    );
    connectionId = created.rows[0].id;
    await client.query(
      `SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',1,$2::jsonb)`,
      [connectionId, JSON.stringify(encrypted)],
    );
  });
  record(Boolean(connectionId), "create connection and store encrypted secret");

  await db.query(
    `INSERT INTO commerce_payment_intents (
       tenant_id, business_id, storefront_id, order_id, order_public_reference,
       provider, provider_reference, status, currency_code, amount_minor, connection_id
     ) VALUES ($1,$2,$3,$4,'ORD-A1B2C3D4','mock','mock_a1b2c3d4e5f6','created','NGN',1000,$5)`,
    [A, BIZ_A, SF_A, ORDER_A, connectionId],
  );

  const list = await withWebhookIngress(url, async (client) => {
    const payloads = await client.query(
      `SELECT bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock','mock_a1b2c3d4e5f6') AS p`,
      [connectionId],
    );
    return payloads.rows[0]?.p;
  });
  record(Array.isArray(list) && list.length === 1, "webhook ingress can load secret payloads via DEFINER");
  const resolved = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT connection_id FROM bomi.commerce_payment_webhook_resolve_intent('mock','mock_a1b2c3d4e5f6')`,
    );
    return row.rows[0];
  });
  record(resolved?.connection_id === connectionId, "webhook resolves intent connection by reference");

  const tableCheck = await db.query(
    `SELECT to_regclass('public.commerce_payment_late_success_review') AS reg`,
  );
  record(Boolean(tableCheck.rows[0]?.reg), "late success review table exists");

  const secondConn = await withApp(A, UA, async (client) => {
    const row = await client.query(
      `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','Second mock','test') AS id`,
      [BIZ_A],
    );
    return row.rows[0]?.id;
  });
  const multi = await withApp(A, UA, async (client) => {
    const rows = await client.query(
      `SELECT count(*)::int AS c FROM commerce_business_payment_connection WHERE business_id=$1::uuid`,
      [BIZ_A],
    );
    return rows.rows[0].c;
  });
  record(Boolean(secondConn) && multi >= 2, "multiple merchant connections per provider allowed");

  await db.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant B','active') ON CONFLICT DO NOTHING`,
    [B],
  );
  await db.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active') ON CONFLICT DO NOTHING`, [
    UB,
  ]);
  await db.query(
    `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active') ON CONFLICT DO NOTHING`,
    [B, UB],
  );
  const crossTenant = await withApp(B, UB, async (client) => {
    const rows = await client.query(
      `SELECT count(*)::int AS c FROM commerce_business_payment_connection`,
    );
    return rows.rows[0].c;
  });
  record(crossTenant === 0, "cross-tenant connection SELECT isolation");

  let foreignSecretPayloadLen = -1;
  try {
    foreignSecretPayloadLen = await withApp(B, UB, async (client) => {
      const row = await client.query(
        `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret')) AS n`,
        [connectionId],
      );
      return row.rows[0].n;
    });
  } catch {
    foreignSecretPayloadLen = -99;
  }
  record(
    foreignSecretPayloadLen === 0 || foreignSecretPayloadLen === -99,
    "bomi_app cannot read foreign connection secrets via secret_payloads",
    foreignSecretPayloadLen === -99 ? "rejected" : `len=${foreignSecretPayloadLen}`,
  );

  let escalateForeignLen = -1;
  try {
    escalateForeignLen = await withApp(B, UB, async (client) => {
      await client.query("SET LOCAL ROLE bomi_payment_webhook");
      const row = await client.query(
        `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock','mock_a1b2c3d4e5f6')) AS n`,
        [connectionId],
      );
      return row.rows[0].n;
    });
  } catch {
    escalateForeignLen = -99;
  }
  record(
    escalateForeignLen === -99,
    "compromised bomi_app cannot SET ROLE webhook after 0050",
    escalateForeignLen === -99 ? "set role denied" : `unexpected len=${escalateForeignLen}`,
  );

  await withApp(A, UA, async (client) => {
    try {
      await client.query(
        `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','COD test','test')`,
        [BIZ_A],
      );
    } catch {
      /* ignore */
    }
  });
  const codPolicy = await db.query(
    `SELECT cod_allowed FROM commerce_business_payment_policy WHERE tenant_id=$1 AND business_id=$2`,
    [A, BIZ_A],
  );
  record(
    codPolicy.rowCount === 0 || codPolicy.rows[0]?.cod_allowed === false,
    "business COD policy default off (no row or cod_allowed false)",
  );

  await db.query(
    `INSERT INTO commerce_storefront_payment_settings
       (tenant_id, business_id, storefront_id, enabled, provider, preferred_provider)
     VALUES ($1,$2,$3,true,'mock','mock')
     ON CONFLICT (tenant_id, storefront_id) DO UPDATE SET enabled=true, preferred_provider='mock'`,
    [A, BIZ_A, SF_A],
  );
  await db.query(
    `INSERT INTO commerce_storefront_payment_provider_enablements
       (tenant_id, business_id, storefront_id, provider, enabled, connection_id)
     VALUES ($1,$2,$3,'mock',true,$4)
     ON CONFLICT (tenant_id, storefront_id, provider) DO UPDATE SET connection_id=$4, enabled=true`,
    [A, BIZ_A, SF_A, connectionId],
  );

  await db.query(
    `UPDATE commerce_business_payment_connection SET status='degraded' WHERE id=$1::uuid`,
    [connectionId],
  );
  await db.query(
    `UPDATE commerce_orders SET payment_method='online_prepaid' WHERE id=$1::uuid`,
    [ORDER_A],
  );
  let degradedBlocked = false;
  try {
    await withApp(A, UA, async (client) => {
      await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [SF_A]);
      await client.query(
        `SELECT bomi.commerce_create_payment_intent($1::uuid,'idem-degraded-01',NULL,'inline',NULL)`,
        [ORDER_A],
      );
    });
  } catch {
    degradedBlocked = true;
  }
  record(degradedBlocked, "degraded connection blocks new payment intent");

  await db.query(
    `UPDATE commerce_business_payment_connection SET status='active' WHERE id=$1::uuid`,
    [connectionId],
  );
  await db.query(
    `UPDATE commerce_business_payment_connection SET status='active' WHERE id=$1::uuid`,
    [connectionId],
  );

  const ORDER_LATE = "cb000000-0000-4000-8000-0000000000c3";
  await db.query(
    `INSERT INTO commerce_orders (
       id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
       status, payment_status, payment_method, currency_code, subtotal_minor, total_minor,
       fulfilment_method, contact_name, contact_email, time_zone, guest_access_token_hash,
       guest_access_token_expires_at, request_fingerprint
     ) VALUES (
       $1,$2,$3,$4,$5,$6,'ORD-C0FFEE01','cancelled','pending','online_prepaid','NGN',
       900,900,'collection','Guest','late@example.test','Africa/Lagos',
       'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
       now() + interval '1 day','late-test'
     ) ON CONFLICT DO NOTHING`,
    [ORDER_LATE, A, SF_A, BIZ_A, BRANCH_A, CUSTOMER_A],
  );
  await db.query(
    `INSERT INTO commerce_payment_intents (
       tenant_id, business_id, storefront_id, order_id, order_public_reference,
       provider, provider_reference, status, currency_code, amount_minor, connection_id
     ) VALUES ($1,$2,$3,$4,'ORD-C0FFEE01','mock','mock_late00000001','processing','NGN',900,$5)`,
    [A, BIZ_A, SF_A, ORDER_LATE, connectionId],
  );
  const applyLate = await db.query(
    `SELECT bomi.commerce_apply_payment_provider_event(
       'mock','evt-late-001','mock_late00000001','payment_succeeded','succeeded',900::bigint,'NGN',
       repeat('a',64)
     ) AS result`,
  );
  const reviewCount = await db.query(
    `SELECT count(*)::int AS c FROM commerce_payment_late_success_review WHERE order_id=$1::uuid AND status='open'`,
    [ORDER_LATE],
  );
  record(applyLate.rows[0]?.result === "applied" && reviewCount.rows[0].c === 1, "late success on cancelled order opens review");

  const dupFirst = await db.query(
    `SELECT bomi.commerce_apply_payment_provider_event(
       'mock','evt-dup-conn-01','mock_a1b2c3d4e5f6','payment_processing','processing',1000::bigint,'NGN',
       repeat('d',64)
     ) AS result`,
  );
  const dup = await db.query(
    `SELECT bomi.commerce_apply_payment_provider_event(
       'mock','evt-dup-conn-01','mock_a1b2c3d4e5f6','payment_succeeded','succeeded',1000::bigint,'NGN',
       repeat('e',64)
     ) AS result`,
  );
  record(
    dupFirst.rows[0]?.result === "applied" && dup.rows[0]?.result === "applied",
    "duplicate provider_event_id returns idempotent apply_result",
  );

  await withApp(A, UA, async (client) => {
    await client.query(
      `SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',2,$2::jsonb)`,
      [connectionId, JSON.stringify({ ...encrypted, keyVersion: 2 })],
    );
  });
  const gracePayloads = await withWebhookIngress(url, async (client) => {
    const row = await client.query(
      `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock','mock_a1b2c3d4e5f6')) AS c`,
      [connectionId],
    );
    return row.rows[0]?.c;
  });
  record(Number(gracePayloads) >= 1, "rotation retains webhook secret within grace window");

  await db.end();
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* ignore */
  }

  const failed = results.filter(([s]) => s === "FAIL");
  for (const [status, name] of results) console.log(`${status} ${name}`);
  if (failed.length) process.exit(1);
  console.log(`SC-PAY INT-01 connection disposable: ${results.length} checks passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});