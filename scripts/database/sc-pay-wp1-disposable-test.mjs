#!/usr/bin/env node
/**
 * SC-PAY WP1 disposable PostgreSQL adversarial matrix (local container only).
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-wp1-test";
const port = 54349;
const database = "bomi_sc_pay_wp1";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const LEGAL_B = "b1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const BIZ_B = "b2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const CUSTOMER_A = "ca000000-0000-4000-8000-0000000000a1";
const ORDER_A = "cb000000-0000-4000-8000-0000000000a1";
const ORDER_B = "cb000000-0000-4000-8000-0000000000b2";
const ORDER_REF = "ORD-A1B2C3D4";
const ORDER_REF_B = "ORD-B2C3D4E5";

const WP1_FILES = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
];

const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");
}

async function withApp(tenantId, userId, storefrontId, fn) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    if (userId) await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    if (storefrontId) await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [storefrontId]);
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

async function applyFiles(admin, files) {
  for (const file of files) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function seedMinimal(admin) {
  await admin.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active'),($2,'Tenant B','active')`,
    [A, B],
  );
  await admin.query(`INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')`, [UA, UB]);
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
    `INSERT INTO commerce_storefronts
       (id,tenant_id,business_id,branch_id,name,slug,status,publication_state,default_currency,time_zone,created_by)
     VALUES ($1,$2,$3,$4,'Store A One','store-a-one','active','published','NGN','Africa/Lagos',$5)`,
    [SF_A, A, BIZ_A, BRANCH_A, UA],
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
}

async function seedPaymentFixture(admin) {
  await admin.query(
    `INSERT INTO commerce_storefront_payment_settings
       (tenant_id, business_id, storefront_id, enabled, provider, preferred_provider)
     VALUES ($1::uuid,$2::uuid,$3::uuid,true,'mock','mock')
     ON CONFLICT (tenant_id, storefront_id) DO UPDATE
       SET enabled = true, provider = 'mock', preferred_provider = 'mock'`,
    [A, BIZ_A, SF_A],
  );
  await admin.query(
    `INSERT INTO commerce_storefront_payment_provider_enablements
       (tenant_id, business_id, storefront_id, provider, enabled)
     VALUES ($1::uuid,$2::uuid,$3::uuid,'mock',true)
     ON CONFLICT (tenant_id, storefront_id, provider) DO UPDATE SET enabled = true`,
    [A, BIZ_A, SF_A],
  );
  await admin.query(
    `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
     VALUES ($1::uuid,$2::uuid,$3::uuid,'SC-PAY Customer','pay@example.test','guest')
     ON CONFLICT DO NOTHING`,
    [CUSTOMER_A, A, BIZ_A],
  );
  await admin.query(
    `INSERT INTO commerce_orders
       (id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
        status, payment_status, currency_code, subtotal_minor, total_minor, fulfilment_method,
        contact_name, contact_email, guest_access_token_hash, guest_access_token_expires_at, request_fingerprint)
     VALUES
       ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,
        'pending','pending','NGN',50000,50000,'collection',
        'Payer','pay@example.test','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        now() + interval '7 days','sc-pay-wp1')
     ON CONFLICT DO NOTHING`,
    [ORDER_A, A, SF_A, BIZ_A, BRANCH_A, CUSTOMER_A, ORDER_REF],
  );
  await admin.query(
    `INSERT INTO commerce_orders
       (id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
        status, payment_status, currency_code, subtotal_minor, total_minor, fulfilment_method,
        contact_name, contact_email, guest_access_token_hash, guest_access_token_expires_at, request_fingerprint)
     VALUES
       ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,
        'pending','pending','NGN',32000,32000,'collection',
        'Payer B','payer-b@example.test','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        now() + interval '7 days','sc-pay-wp1-b')
     ON CONFLICT DO NOTHING`,
    [ORDER_B, A, SF_A, BIZ_A, BRANCH_A, CUSTOMER_A, ORDER_REF_B],
  );
}

async function configureStorefrontPayment(tenantId, userId, storefrontId, body) {
  return withApp(tenantId, userId, null, async (client) => {
    await client.query(
      `SELECT bomi.commerce_configure_storefront_payment($1::uuid, $2::boolean, $3::text, $4::jsonb)`,
      [storefrontId, body.enabled, body.preferred, JSON.stringify(body.providers)],
    );
  });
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
    for (const role of ["anon", "authenticated", "service_role"]) {
      await admin.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${role}') THEN
           CREATE ROLE ${role} NOLOGIN; END IF; END $$`,
      );
    }

    const baseFiles = STOREFRONT_COMMERCE_SCHEMA_FILES.filter((f) => !WP1_FILES.includes(f));
    await applyFiles(admin, baseFiles);
    record(true, "base schema through 0036 applied");

    await seedMinimal(admin);

    const pre = await admin.query("SELECT to_regclass('public.commerce_payment_intents') AS reg");
    record(pre.rows[0].reg === null, "0037 not present before upgrade");

    await applyFiles(admin, WP1_FILES);
    record(true, "0037/007/032 upgrade applied");

    await applyFiles(admin, WP1_FILES);
    record(true, "0037/007/032 idempotent rerun");

    for (const [tenantId, userId] of [
      [A, UA],
      [B, UB],
    ]) {
      await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [tenantId]);
      await admin.query(
        `INSERT INTO commerce_permission_grants
           (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
         SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
           FROM permissions AS permission
          WHERE permission.code LIKE 'commerce.payment.%'
         ON CONFLICT DO NOTHING`,
        [tenantId, userId],
      );
    }
    await admin.query("SELECT set_config('bomi.tenant_id','',false)");

    await seedPaymentFixture(admin);

    const perms = await admin.query(
      `SELECT count(*)::int AS c FROM permissions WHERE code LIKE 'commerce.payment.%'`,
    );
    record(perms.rows[0].c === 3, "payment permissions seeded", String(perms.rows[0].c));

    const registry = await admin.query(
      `SELECT provider_key, status FROM commerce_payment_provider_registry ORDER BY sort_order`,
    );
    const keys = registry.rows.map((r) => r.provider_key);
    record(keys.includes("moniepoint") && keys.includes("paystack"), "registry includes moniepoint and paystack");
    record(
      registry.rows.find((r) => r.provider_key === "flutterwave")?.status === "inactive",
      "flutterwave registered inactive (future adapter)",
    );

    const intentId = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, NULL, 'inline') AS id`,
          [ORDER_A, "pay-idem-0001"],
        )
      ).rows[0].id,
    );
    record(!!intentId, "create payment intent");

    const providerOnIntent = (
      await admin.query(`SELECT provider FROM commerce_payment_intents WHERE id=$1::uuid`, [intentId])
    ).rows[0].provider;
    record(providerOnIntent === "mock", "intent uses eligible default provider (mock inline)", providerOnIntent);

    await configureStorefrontPayment(A, UA, SF_A, {
      enabled: true,
      preferred: "moniepoint",
      providers: [
        { provider: "moniepoint", enabled: true },
        { provider: "paystack", enabled: true },
      ],
    });

    const redirectChoices = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT provider_key, is_preferred FROM bomi.commerce_list_checkout_payment_providers($1::uuid, $2, $3)`,
          [SF_A, "NGN", "redirect"],
        )
      ).rows,
    );
    const redirectKeys = redirectChoices.map((row) => row.provider_key);
    record(
      redirectKeys.includes("paystack") && !redirectKeys.includes("moniepoint"),
      "redirect checkout lists paystack only (checkout mode — moniepoint not redirect)",
      redirectKeys.join(","),
    );

    const ussdChoices = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT provider_key FROM bomi.commerce_list_checkout_payment_providers($1::uuid, $2, $3, $4)`,
          [SF_A, "NGN", "redirect", "ussd"],
        )
      ).rows,
    );
    record(
      ussdChoices.length === 1 && ussdChoices[0].provider_key === "paystack",
      "payment method ussd filters to paystack",
    );

    let methodRejected = false;
    try {
      await withApp(A, UA, SF_A, async (client) => {
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, $3, 'redirect', $4)`,
          [ORDER_B, "pay-method-mismatch", "paystack", "pos"],
        );
      });
    } catch {
      methodRejected = true;
    }
    record(methodRejected, "incompatible payment method rejected at intent create");

    const posChoices = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT provider_key, is_preferred FROM bomi.commerce_list_checkout_payment_providers($1::uuid, $2, $3)`,
          [SF_A, "NGN", "pos_push"],
        )
      ).rows,
    );
    record(
      posChoices.some((row) => row.provider_key === "moniepoint" && row.is_preferred),
      "pos_push lists moniepoint as preferred",
    );

    const defaultRedirectIntent = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, NULL, 'redirect') AS id`,
          [ORDER_B, "pay-multi-default"],
        )
      ).rows[0].id,
    );
    const defaultRedirectProvider = (
      await admin.query(`SELECT provider FROM commerce_payment_intents WHERE id=$1::uuid`, [
        defaultRedirectIntent,
      ])
    ).rows[0].provider;
    record(defaultRedirectProvider === "paystack", "default redirect intent prefers paystack when moniepoint ineligible");

    const paystackExplicit = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, $3, 'redirect') AS id`,
          [ORDER_B, "pay-multi-paystack", "paystack"],
        )
      ).rows[0].id,
    );
    record(!!paystackExplicit, "customer-selected paystack intent");

    await admin.query(
      `INSERT INTO commerce_payment_provider_registry
         (provider_key, display_name, status, capabilities, sort_order)
       VALUES (
         'future_provider',
         'Future Gateway',
         'active',
         '{"integrationTier":"future","checkoutModes":["redirect"],"paymentMethods":["card"],"webhook":{"signature":"custom"},"currencies":["NGN"],"refunds":false,"splitSettlement":"none"}'::jsonb,
         15
       )
       ON CONFLICT (provider_key) DO UPDATE SET status = 'active'`,
    );
    await configureStorefrontPayment(A, UA, SF_A, {
      enabled: true,
      preferred: "moniepoint",
      providers: [
        { provider: "moniepoint", enabled: true },
        { provider: "paystack", enabled: true },
        { provider: "future_provider", enabled: true },
      ],
    });
    const futureIntent = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, $3, 'redirect') AS id`,
          [ORDER_B, "pay-future", "future_provider"],
        )
      ).rows[0].id,
    );
    record(!!futureIntent, "future registry provider selectable without schema change");

    let disabledRejected = false;
    await configureStorefrontPayment(A, UA, SF_A, {
      enabled: true,
      preferred: "moniepoint",
      providers: [
        { provider: "moniepoint", enabled: true },
        { provider: "paystack", enabled: false },
      ],
    });
    try {
      await withApp(A, UA, SF_A, async (client) => {
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, $3, 'redirect')`,
          [ORDER_B, "pay-disabled", "paystack"],
        );
      });
    } catch {
      disabledRejected = true;
    }
    record(disabledRejected, "disabled storefront provider rejected at intent create");

    let inactiveConfigureBlocked = false;
    try {
      await configureStorefrontPayment(A, UA, SF_A, {
        enabled: true,
        preferred: "flutterwave",
        providers: [{ provider: "flutterwave", enabled: true }],
      });
    } catch {
      inactiveConfigureBlocked = true;
    }
    record(inactiveConfigureBlocked, "inactive registry provider rejected at configure");

    await configureStorefrontPayment(A, UA, SF_A, {
      enabled: true,
      preferred: "moniepoint",
      providers: [
        { provider: "moniepoint", enabled: true },
        { provider: "paystack", enabled: true },
      ],
    });

    let arbitraryRejected = false;
    try {
      await withApp(A, UA, SF_A, async (client) => {
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, $3, 'redirect')`,
          [ORDER_B, "pay-arbitrary", "evil_gateway"],
        );
      });
    } catch {
      arbitraryRejected = true;
    }
    record(arbitraryRejected, "arbitrary client provider rejected");

    let currencyFiltered = 0;
    await withApp(A, UA, SF_A, async (client) => {
      const rows = await client.query(
        `SELECT count(*)::int AS c FROM bomi.commerce_list_checkout_payment_providers($1::uuid, $2, $3)`,
        [SF_A, "USD", "redirect"],
      );
      currencyFiltered = rows.rows[0].c;
    });
    record(currencyFiltered === 0, "currency incompatibility filters all providers");

    let crossTenantConfigure = false;
    try {
      await configureStorefrontPayment(B, UB, SF_A, {
        enabled: true,
        preferred: "paystack",
        providers: [{ provider: "paystack", enabled: true }],
      });
    } catch {
      crossTenantConfigure = true;
    }
    record(crossTenantConfigure, "cross-tenant payment configure rejected");

    const intentRow = await admin.query(
      `SELECT amount_minor, currency_code, provider FROM commerce_payment_intents WHERE id=$1::uuid`,
      [intentId],
    );
    record(
      Number(intentRow.rows[0].amount_minor) === 50000 && intentRow.rows[0].currency_code === "NGN",
      "intent amount/currency copied from order",
    );

    const idem2 = await withApp(A, UA, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_create_payment_intent($1::uuid, $2, NULL, 'inline') AS id`,
          [ORDER_A, "pay-idem-0001"],
        )
      ).rows[0].id,
    );
    record(idem2 === intentId, "intent idempotency key returns same intent");

    const providerRef = (
      await admin.query(`SELECT provider_reference FROM commerce_payment_intents WHERE id=$1::uuid`, [
        intentId,
      ])
    ).rows[0].provider_reference;
    const payProvider = providerOnIntent;

    let blocked = false;
    try {
      await withApp(A, UA, SF_A, async (client) => {
        await client.query(
          `UPDATE commerce_orders SET payment_status='paid' WHERE id=$1::uuid`,
          [ORDER_A],
        );
      });
    } catch {
      blocked = true;
    }
    record(blocked, "direct payment_status update blocked for bomi_app");

    const processing = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,$2,$3,'payment_processing','processing',$4::bigint,$5,$6) AS r`,
          [
            payProvider,
            `evt-proc-${randomBytes(4).toString("hex")}`,
            providerRef,
            50000,
            "NGN",
            digest({ phase: "processing" }),
          ],
        )
      ).rows[0].r,
    );
    record(processing === "applied", "provider processing event applied", processing);

    const applyOk = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,$2,$3,'payment_succeeded','succeeded',$4::bigint,$5,$6) AS r`,
          [
            payProvider,
            `evt-${randomBytes(4).toString("hex")}`,
            providerRef,
            50000,
            "NGN",
            digest({ ok: true }),
          ],
        )
      ).rows[0].r,
    );
    record(applyOk === "applied", "provider success event applied", applyOk);

    const paid = await admin.query(`SELECT payment_status FROM commerce_orders WHERE id=$1::uuid`, [
      ORDER_A,
    ]);
    record(paid.rows[0].payment_status === "paid", "order payment_status paid via server event");

    const audit = await admin.query(
      `SELECT count(*)::int AS c FROM audit_events
        WHERE tenant_id=$1::uuid AND action IN ('commerce.payment_intent_created','commerce.payment_succeeded')`,
      [A],
    );
    record(audit.rows[0].c >= 2, "commerce payment audit events recorded");

    const dup = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,'evt-dup-fixed',$2,'payment_succeeded','succeeded',$3::bigint,$4,$5) AS r`,
          [payProvider, providerRef, 50000, "NGN", digest({ dup: 1 })],
        )
      ).rows[0].r,
    );
    const dup2 = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,'evt-dup-fixed',$2,'payment_succeeded','succeeded',$3::bigint,$4,$5) AS r`,
          [payProvider, providerRef, 50000, "NGN", digest({ dup: 2 })],
        )
      ).rows[0].r,
    );
    record(dup === "applied" || dup === "duplicate_ignored", "first duplicate-path event", dup);
    record(dup2 === "duplicate_ignored", "duplicate provider_event_id ignored", dup2);

    const evtRows = await admin.query(
      `SELECT count(*)::int AS c FROM commerce_payment_provider_events WHERE provider_event_id='evt-dup-fixed'`,
    );
    record(evtRows.rows[0].c === 1, "single provider_event row for duplicate id");

    const badAmount = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,$2,$3,'payment_succeeded','succeeded',1::bigint,$4,$5) AS r`,
          [payProvider, `evt-bad-amt-${randomBytes(3).toString("hex")}`, providerRef, "NGN", digest({})],
        )
      ).rows[0].r,
    );
    record(badAmount === "rejected_amount", "client-supplied wrong amount rejected", badAmount);

    const terminal = await withApp(A, null, SF_A, async (client) =>
      (
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             $1::text,$2,$3,'payment_failed','failed',$4::bigint,$5,$6) AS r`,
          [
            payProvider,
            `evt-terminal-${randomBytes(3).toString("hex")}`,
            providerRef,
            50000,
            "NGN",
            digest({ fail: true }),
          ],
        )
      ).rows[0].r,
    );
    record(terminal === "rejected_terminal_conflict", "no downgrade after succeeded", terminal);

    let providerMismatch = false;
    try {
      await withApp(A, null, SF_A, async (client) => {
        await client.query(
          `SELECT bomi.commerce_apply_payment_provider_event(
             'paystack',$1,$2,'payment_processing','processing',$3::bigint,$4,$5)`,
          [
            `evt-mismatch-${randomBytes(3).toString("hex")}`,
            providerRef,
            50000,
            "NGN",
            digest({ mismatch: true }),
          ],
        );
      });
    } catch {
      providerMismatch = true;
    }
    record(providerMismatch, "provider event bound to intent provider (mismatch rejected)");

    await admin.query(`GRANT bomi_payment_webhook TO bomi_app`);
    const webhookRole = await withApp(A, null, SF_A, async (client) => {
      await client.query("SET LOCAL ROLE bomi_payment_webhook");
      return (
        await client.query(
          `SELECT has_function_privilege('bomi.commerce_apply_payment_provider_event(text,text,text,text,text,bigint,text,text)','EXECUTE') AS ok`,
        )
      ).rows[0].ok;
    });
    record(webhookRole === true, "webhook role may execute ingest function");

    let tenantLeak = 0;
    await withApp(B, UB, SF_A, async (client) => {
      const rows = await client.query(`SELECT count(*)::int AS c FROM commerce_payment_intents`);
      tenantLeak = rows.rows[0].c;
    });
    record(tenantLeak === 0, "tenant B cannot read tenant A payment intents");

    const owner = await admin.query(
      `SELECT pg_get_userbyid(p.proowner) AS owner
         FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname='bomi' AND p.proname='commerce_apply_payment_provider_event'`,
    );
    record(owner.rows[0]?.owner === "bomi_payment_owner", "apply function owned by bomi_payment_owner");
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const failed = results.filter((r) => r[0] === "FAIL");
  console.log(JSON.stringify({ event: "sc_pay_wp1_disposable", total: results.length, failed: failed.length, results }));
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp1_disposable_fail", error: error.message, results }));
  process.exit(1);
});