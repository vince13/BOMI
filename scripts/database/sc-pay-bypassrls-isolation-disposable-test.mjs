#!/usr/bin/env node
/**
 * Tenant-isolation matrix: bomi_payment_owner BYPASSRLS on vs off (local disposable PG only).
 * Reuses SC-PAY conn disposable fixture patterns.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
} from "./storefront-commerce-schema.mjs";
import {
  appPoolUrl,
  ensureDisposablePaymentPrincipals,
  withWebhookIngress,
} from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-bypassrls-test";
const port = 54356;
const database = "bomi_sc_pay_bypassrls";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const LEGAL_A = "a1000000-0000-4000-8000-000000000001";
const BIZ_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const ORDER_A = "cb000000-0000-4000-8000-0000000000a1";
const CUSTOMER_A = "ca000000-0000-4000-8000-0000000000a1";

const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function applyFiles(admin, files) {
  for (const f of files) {
    await admin.query(readFileSync(path.join(root, f), "utf8"));
  }
}

async function withRole(role, tenantId, userId, fn) {
  const connectionString = role === "bomi_app" ? appPoolUrl(url) : url;
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL ROLE ${role}`);
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    if (userId) await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await client.end();
  }
}

async function seedConnFixture(db) {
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
  for (const [t, u] of [
    [A, UA],
    [B, UB],
  ]) {
    await db.query("SELECT set_config('bomi.tenant_id',$1,false)", [t]);
    await db.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
       SELECT $1,$2,permission.id,'tenant',NULL,'active',$2
         FROM permissions AS permission WHERE permission.code LIKE 'commerce.%'`,
      [t, u],
    );
  }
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
}

async function runScenario(bypassRls) {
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
  let db;
  for (let i = 0; i < 60; i++) {
    const probe = new pg.Client({ connectionString: url });
    try {
      await probe.connect();
      db = probe;
      break;
    } catch {
      await probe.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!db) throw new Error("database not ready");

  const checks = [];
  const record = (ok, name, detail = "") => checks.push({ ok, name, detail });

  try {
    await applyFiles(db, STOREFRONT_COMMERCE_SCHEMA_FILES);
    await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
    await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
    await ensureDisposablePaymentPrincipals(db, database);
    if (!bypassRls) await db.query(`ALTER ROLE bomi_payment_owner NOBYPASSRLS`);
    const bypass = await db.query(`SELECT rolbypassrls FROM pg_roles WHERE rolname='bomi_payment_owner'`);
    record(bypass.rows[0].rolbypassrls === bypassRls, "role rolbypassrls flag", String(bypass.rows[0].rolbypassrls));

    await seedConnFixture(db);
    const encrypted = { ciphertext: "AA==", iv: "BB==", tag: "CC==", keyVersion: 1 };
    let connectionId;
    await withRole("bomi_app", A, UA, async (client) => {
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
    record(Boolean(connectionId), "fixture connection + secret");

    const PAY_REF = "mock_a1b2c3d4e5f6";
    await db.query(
      `INSERT INTO commerce_payment_intents (
         tenant_id, business_id, storefront_id, order_id, order_public_reference,
         provider, provider_reference, status, currency_code, amount_minor, connection_id
       ) VALUES ($1,$2,$3,$4,'ORD-A1B2C3D4','mock',$6,'created','NGN',1000,$5)`,
      [A, BIZ_A, SF_A, ORDER_A, connectionId, PAY_REF],
    );

    let appDirectSecret = "open";
    try {
      const n = await withRole("bomi_app", A, UA, async (c) => {
        const r = await c.query(`SELECT count(*)::int AS c FROM commerce_business_payment_connection_secret`);
        return r.rows[0].c;
      });
      appDirectSecret = n === 0 ? "blocked" : `rows=${n}`;
    } catch {
      appDirectSecret = "permission_denied";
    }
    record(appDirectSecret !== "open", "bomi_app direct secret table access", appDirectSecret);

    const crossSel = await withRole("bomi_app", B, UB, async (c) => {
      const r = await c.query(`SELECT count(*)::int AS c FROM commerce_business_payment_connection`);
      return r.rows[0].c;
    });
    record(crossSel === 0, "bomi_app cross-tenant connection SELECT");

    let foreignPayloadLen = -1;
    try {
      foreignPayloadLen = await withRole("bomi_app", B, UB, async (c) => {
        const r = await c.query(
          `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret')) AS n`,
          [connectionId],
        );
        return r.rows[0].n;
      });
    } catch (e) {
      foreignPayloadLen = -99;
      record(true, "bomi_app foreign connection secret_payloads", e.message.slice(0, 80));
    }
    if (foreignPayloadLen >= 0) {
      record(foreignPayloadLen === 0, "bomi_app foreign connection secret_payloads (no leak)", `len=${foreignPayloadLen}`);
    }

    let webhookPayloadLen = -1;
    try {
      webhookPayloadLen = await withWebhookIngress(url, async (c) => {
        const r = await c.query(
          `SELECT jsonb_array_length(bomi.commerce_payment_webhook_secret_payloads($1::uuid,'webhook_secret','mock',$2)) AS n`,
          [connectionId, PAY_REF],
        );
        return r.rows[0].n;
      });
      record(webhookPayloadLen >= 1, "webhook ingress secret_payloads for valid connection", `len=${webhookPayloadLen}`);
    } catch (e) {
      record(false, "webhook ingress secret_payloads for valid connection", e.message.slice(0, 100));
    }

    let storeForeign = false;
    try {
      await withRole("bomi_app", B, UB, async (c) => {
        await c.query(`SELECT bomi.commerce_store_payment_connection_secret($1::uuid,'webhook_secret',1,'{}'::jsonb)`, [
          connectionId,
        ]);
      });
      storeForeign = true;
    } catch {
      storeForeign = false;
    }
    record(!storeForeign, "bomi_app store_secret on foreign connection rejected");

    const codCross = await withRole("bomi_app", B, UB, async (c) => {
      const r = await c.query(`SELECT bomi.commerce_public_cod_allowed($1::uuid) AS ok`, [SF_A]);
      return r.rows[0].ok;
    });
    record(codCross !== true, "commerce_public_cod_allowed cross-tenant storefront", String(codCross));

    let applyResult = "";
    try {
      applyResult = await withRole("bomi_payment_webhook", B, null, async (c) => {
        const r = await c.query(
          `SELECT bomi.commerce_apply_payment_provider_event('mock','evt_x12345678','mock_a1b2c3d4e5f6','payment_succeeded','succeeded',1000,'NGN',repeat('a',64)) AS result`,
        );
        return r.rows[0].result;
      });
    } catch (e) {
      applyResult = `error:${e.message.slice(0, 60)}`;
    }
    record(
      !String(applyResult).startsWith("error:"),
      "webhook apply_event reaches intent by provider_reference (no cross-DB error)",
      applyResult,
    );
  } finally {
    await db.end().catch(() => {});
    try {
      docker(["rm", "-f", container]);
    } catch {}
  }

  return {
    label: bypassRls ? "bypassrls_enabled" : "bypassrls_disabled",
    bypassRls,
    checks,
    failed: checks.filter((c) => !c.ok).length,
  };
}

async function runDisabledImpactOnSameDb() {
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
  let db;
  for (let i = 0; i < 60; i++) {
    const probe = new pg.Client({ connectionString: url });
    try {
      await probe.connect();
      db = probe;
      break;
    } catch {
      await probe.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!db) throw new Error("database not ready");
  const checks = [];
  const record = (ok, name, detail = "") => checks.push({ ok, name, detail });
  try {
    await applyFiles(db, STOREFRONT_COMMERCE_SCHEMA_FILES);
    await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
    await applyFiles(db, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
    await ensureDisposablePaymentPrincipals(db, database);
    await seedConnFixture(db);
    let createOk = false;
    try {
      await withRole("bomi_app", A, UA, async (c) => {
        await c.query(`SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','x','test')`, [BIZ_A]);
      });
      createOk = true;
    } catch {}
    record(createOk, "with BYPASSRLS (default): create_connection works");
    await db.query(`ALTER ROLE bomi_payment_owner NOBYPASSRLS`);
    let createFail = false;
    try {
      await withRole("bomi_app", A, UA, async (c) => {
        await c.query(`SELECT bomi.commerce_create_payment_connection($1::uuid,'mock','y','test')`, [BIZ_A]);
      });
    } catch (e) {
      createFail = e.message.includes("not active") || e.message.includes("permission");
    }
    record(createFail, "after NOBYPASSRLS: create_connection fails (registry FORCE RLS)");
  } finally {
    await db.end().catch(() => {});
    try {
      docker(["rm", "-f", container]);
    } catch {}
  }
  return { label: "nobypassrls_impact", checks, failed: checks.filter((c) => !c.ok).length };
}

async function main() {
  const report = {
    event: "sc_pay_bypassrls_isolation",
    collected_utc: new Date().toISOString(),
    migration_0037_intent: "bomi_payment_owner BYPASSRLS is required by 0037 validate block",
    scenarios: [await runScenario(true), await runDisabledImpactOnSameDb()],
  };
  report.all_ok = report.scenarios.every((s) => s.failed === 0);
  mkdirSync(path.join(root, ".local"), { recursive: true });
  const outPath = path.join(root, ".local/sc-pay-bypassrls-isolation-report.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.all_ok ? 0 : 1);
}

main().catch((e) => {
  console.error(JSON.stringify({ error: e.message }));
  process.exit(1);
});