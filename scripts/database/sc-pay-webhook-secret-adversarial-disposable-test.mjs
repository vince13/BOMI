#!/usr/bin/env node
/**
 * SC-PAY: adversarial webhook secret authorization — compromised bomi_app pool session.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
  webhookPoolUrl,
} from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-webhook-secret-adv";
const port = 54358;
const database = "bomi_sc_pay_webhook_adv";
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const LEGAL_B = "b1000000-0000-4000-8000-000000000001";
const BIZ_B = "b2000000-0000-4000-8000-000000000002";
const SF_B = "b5000000-0000-4000-8000-000000000002";
const BRANCH_B = "b3000000-0000-4000-8000-000000000002";
const ORDER_B = "cb000000-0000-4000-8000-0000000000b1";
const CUSTOMER_B = "cb100000-0000-4000-8000-0000000000b1";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const UA_ONLY = UA;

const PAYMENT_CREDENTIAL_KEY = "a".repeat(64);
process.env.PAYMENT_CREDENTIAL_KEY = PAYMENT_CREDENTIAL_KEY;
process.env.PAYMENT_CREDENTIAL_KEY_VERSION = "1";

const checks = [];
const record = (ok, name, detail = "") => checks.push({ ok, name, detail });

const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function applyFiles(admin, files) {
  for (const file of files) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function withSessionClient(connectionString, fn, { tenantId = null, assumeWebhook = false } = {}) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    if (tenantId) {
      await client.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenantId]);
    }
    if (assumeWebhook) {
      await client.query("SET LOCAL ROLE bomi_payment_webhook");
    }
    return await fn(client);
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}

function payloadLen(rows) {
  const v = rows?.[0]?.n;
  return v == null ? -1 : Number(v);
}

async function main() {
  try {
    docker(["rm", "-f", container]);
  } catch {}
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    `POSTGRES_DB=${database}`,
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);

  let admin;
  for (let i = 0; i < 60; i++) {
    const c = new pg.Client({ connectionString: adminUrl });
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

  const appUrl = appPoolUrl(adminUrl);
  const webhookUrl = webhookPoolUrl(adminUrl);

  try {
    await applyFiles(admin, STOREFRONT_COMMERCE_SCHEMA_FILES);
    await applyFiles(admin, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
    await applyFiles(admin, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
    await ensureDisposablePaymentPrincipals(admin, database);

    const memberApp = await admin.query(
      `SELECT pg_has_role('bomi_app','bomi_payment_webhook','MEMBER') AS ok`,
    );
    record(memberApp.rows[0]?.ok === false, "0050 bomi_app cannot assume webhook via membership");

    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active'),($2,'B','active')`,
      [A, B],
    );
    await admin.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')`, [UA, UB]);
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($3,$4,'active')`,
      [A, UA, B, UB],
    );
    for (const [legal, tenant, user, biz, branch, sf] of [
      [LEGAL_A, A, UA, BIZ_A, BRANCH_A, SF_A],
      [LEGAL_B, B, UB, BIZ_B, BRANCH_B, SF_B],
    ]) {
      await admin.query(
        `INSERT INTO legal_entities (id,tenant_id,name,status,owner_user_account_id) VALUES ($1,$2,'L','active',$3)`,
        [legal, tenant, user],
      );
      await admin.query(
        `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'B','active',$4)`,
        [biz, tenant, legal, user],
      );
      await admin.query(
        `INSERT INTO branches (id,tenant_id,business_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Br','active',$4)`,
        [branch, tenant, biz, user],
      );
      await admin.query(
        `INSERT INTO commerce_storefronts
           (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
         VALUES ($1,$2,$3,$4,'S',$5,'active','published','NGN','Africa/Lagos',$6)`,
        [sf, tenant, biz, branch, `store-${tenant.slice(0, 8)}`, user],
      );
    }
    await admin.query(
      `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
       VALUES ($1,$2,$3,'C','c@b.test','guest')`,
      [CUSTOMER_B, B, BIZ_B],
    );
    for (const [tenant, user] of [
      [A, UA],
      [B, UB],
    ]) {
      await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [tenant]);
      await admin.query(
        `INSERT INTO commerce_permission_grants
           (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
         SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
           FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
        [tenant, user],
      );
    }
    await admin.query("SELECT set_config('bomi.tenant_id','',false)");

    await admin.query(
      `INSERT INTO commerce_orders (
         id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference, status,
         payment_status, payment_method, currency_code, subtotal_minor, total_minor,
         fulfilment_method, contact_name, contact_email, time_zone, guest_access_token_hash,
         guest_access_token_expires_at, request_fingerprint
       ) VALUES ($1,$2,$3,$4,$5,$6,'ORD-B1B2C3D4','pending','pending','online_prepaid','NGN',1000,1000,
         'collection','G','c@b.test','Africa/Lagos',repeat('b',64), now() + interval '1 day','adv')`,
      [ORDER_B, B, SF_B, BIZ_B, BRANCH_B, CUSTOMER_B],
    );

    const encrypted = { ciphertext: "AA==", iv: "BB==", tag: "CC==", keyVersion: 1 };
    let connB;
    await admin.query("BEGIN");
    await admin.query("SET LOCAL ROLE bomi_app");
    await admin.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [B]);
    await admin.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [UB]);
    const created = await admin.query(
      `SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','B conn','test') AS id`,
      [BIZ_B],
    );
    connB = created.rows[0].id;
    await admin.query(
      `SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',1,$2::jsonb)`,
      [connB, JSON.stringify(encrypted)],
    );
    await admin.query("COMMIT");

    const B_REF = "mock_tenant_b_secret001";
    await admin.query(
      `INSERT INTO commerce_payment_intents (
         tenant_id, business_id, storefront_id, order_id, order_public_reference,
         provider, provider_reference, status, currency_code, amount_minor, connection_id
       ) VALUES ($1,$2,$3,$4,'ORD-B1B2C3D4','mock',$5,'created','NGN',1000,$6)`,
      [B, BIZ_B, SF_B, ORDER_B, B_REF, connB],
    );

    const resolveDenied = await withSessionClient(appUrl, async (client) => {
      try {
        const r = await client.query(
          `SELECT connection_id FROM bomi.commerce_payment_webhook_resolve_intent('mock',$1)`,
          [B_REF],
        );
        return r.rows.length;
      } catch {
        return -99;
      }
    });
    record(resolveDenied === -99 || resolveDenied === 0, "bomi_app pool cannot resolve webhook intents", String(resolveDenied));

    const scenarios = [
      { tenantId: A, label: "tenant A context" },
      { tenantId: null, label: "no tenant context" },
      { tenantId: B, label: "forged tenant B context" },
    ];

    for (const scenario of scenarios) {
      let assumeFailed = false;
      let len = -1;
      try {
        await withSessionClient(
          appUrl,
          async (client) => {
            const res = await client.query(
              `SELECT jsonb_array_length(
                 bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)
               ) AS n`,
              [connB, B_REF],
            );
            len = payloadLen(res.rows);
          },
          { tenantId: scenario.tenantId, assumeWebhook: true },
        );
      } catch {
        assumeFailed = true;
      }
      const blocked = assumeFailed || len === 0;
      record(
        blocked,
        `compromised bomi_app escalation blocked (${scenario.label})`,
        assumeFailed ? "set role or exec denied" : `len=${len}`,
      );
    }

    const ingressOk = await withSessionClient(
      webhookUrl,
      async (client) => {
        const resolved = await client.query(
          `SELECT connection_id FROM bomi.commerce_payment_webhook_resolve_intent('mock',$1)`,
          [B_REF],
        );
        const r = await client.query(
          `SELECT jsonb_array_length(
             bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)
           ) AS n`,
          [resolved.rows[0]?.connection_id ?? connB, B_REF],
        );
        return payloadLen(r.rows);
      },
      { assumeWebhook: true },
    );
    record(ingressOk === 1, "webhook ingress login retrieves secret with valid resolve binding", `len=${ingressOk}`);

    const acl = await admin.query(`
      SELECT has_function_privilege('bomi_app','bomi.commerce_payment_webhook_secret_payloads(uuid,text,text,text)','EXECUTE') AS app_secret,
             has_function_privilege('bomi_app','bomi.commerce_payment_webhook_resolve_intent(text,text)','EXECUTE') AS app_resolve,
             has_function_privilege('bomi_payment_webhook_login','bomi.commerce_payment_webhook_resolve_intent(text,text)','EXECUTE') AS ingress_resolve`);
    record(acl.rows[0].app_secret === false, "ACL bomi_app EXECUTE secret_payloads revoked");
    record(acl.rows[0].app_resolve === false, "ACL bomi_app EXECUTE resolve_intent revoked");
    record(acl.rows[0].ingress_resolve === false, "ACL ingress login EXECUTE via SET ROLE webhook only", "direct=false expected");
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const report = {
    event: "sc_pay_webhook_secret_adversarial",
    collected_utc: new Date().toISOString(),
    checks,
    all_ok: checks.every((c) => c.ok),
  };
  mkdirSync(path.join(root, ".local"), { recursive: true });
  writeFileSync(path.join(root, ".local/sc-pay-webhook-secret-adversarial.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  process.exit(report.all_ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});