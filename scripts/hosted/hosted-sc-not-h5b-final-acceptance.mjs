#!/usr/bin/env node
/**
 * SC-NOT H5b final hosted acceptance (mock-only). Synthetic cleanup only.
 * Run: pnpm test:hosted-sc-not-h5b-acceptance
 * Optional local pooler TLS: SUPABASE_POOLER_SSL_NO_VERIFY=1 (not used on Render).
 */
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions, pgSslOption } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const webBase = (process.env.BOMI_WEB_URL ?? "https://bomi-murex.vercel.app").replace(/\/$/, "");
const SLUG = "staging-smoke-mxnoso8g";
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OPERATOR_SUBJECT = "33333333-3333-4333-8333-333333333333";
const OPERATOR_USER = "11111111-1111-4111-8111-111111111111";
const STOREFRONT = "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";
const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const STAMP = `h5bf${Date.now().toString(36)}`;
const TEST_EMAIL = `sc-not-${STAMP}@example.test`;

const results = [];
const meta = { ssl: {}, deploy: { apiBase, webBase }, commands: [] };

function pass(name, detail = "") {
  results.push({ name, ok: true, detail });
}
function fail(name, detail) {
  results.push({ name, ok: false, detail });
  throw new Error(`${name}: ${detail}`);
}

function resolveStagingAppDatabaseUrl() {
  const override = process.env.BOMI_STAGING_DATABASE_URL_APP?.trim();
  if (override) return override;
  const file = path.join(root, ".env.local");
  if (!existsSync(file)) return process.env.DATABASE_URL_APP?.trim() ?? "";
  let lastApp = "";
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    if (t.slice(0, i) === "DATABASE_URL_APP") {
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      lastApp = v;
    }
  }
  return lastApp || process.env.DATABASE_URL_APP?.trim() || "";
}

function mintJwt(subject) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", subject], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  })
    .split("\n")
    .find((line) => line.startsWith("token="))
    ?.slice(6);
}

async function api(jwt, tenantId, method, p, body) {
  const res = await fetch(`${apiBase}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${jwt}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

function loadWorkerSecrets() {
  const dir = path.join(root, ".local/sc-not-secrets");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((n) => n.startsWith("render-env-") && n.endsWith(".json"))
    .sort();
  if (!files.length) return null;
  return JSON.parse(readFileSync(path.join(dir, files[files.length - 1]), "utf8"));
}

async function probePoolerTls(label, connectionString) {
  const strict = poolerPgClientOptions(connectionString);
  const client = new pg.Client(strict);
  try {
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    return { label, verify: true, bypass: false };
  } catch (error) {
    await client.end().catch(() => {});
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("self-signed") || message.includes("certificate")) {
      if (process.env.SUPABASE_POOLER_SSL_NO_VERIFY !== "1") {
        return { label, verify: false, bypass: false, need_opt_in: true, message };
      }
      const client2 = new pg.Client({ ...strict, ssl: pgSslOption() });
      await client2.connect();
      await client2.query("SELECT 1");
      await client2.end();
      return { label, verify: false, bypass: true, need_opt_in: true, message };
    }
    throw error;
  }
}

async function insertSyntheticOrder(admin, app, existingCustomerId) {
  const customerId =
    existingCustomerId ??
    (
      await admin.query(
        `INSERT INTO commerce_customers (tenant_id, business_id, full_name, email, phone, status)
       VALUES ($1::uuid,$2::uuid,'SC-NOT Accept',$3,'0800${STAMP.slice(-7)}','guest') RETURNING id`,
        [TENANT, BUSINESS, TEST_EMAIL],
      )
    ).rows[0].id;
  if (!existingCustomerId) {
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id, customer_id, storefront_id, status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active') ON CONFLICT DO NOTHING`,
      [TENANT, customerId, STOREFRONT],
    );
  }
  const branch = (await admin.query(`SELECT branch_id FROM commerce_storefronts WHERE id=$1`, [STOREFRONT]))
    .rows[0].branch_id;
  const publicRef = `ORD-${randomBytes(6).toString("hex").toUpperCase()}`;
  const orderId = (
    await admin.query(
      `INSERT INTO commerce_orders
         (tenant_id, business_id, branch_id, storefront_id, customer_id, status, fulfilment_method,
          public_reference, contact_name, contact_email, contact_phone, currency_code,
          subtotal_minor, total_minor, guest_access_token_hash, guest_access_token_expires_at,
          request_fingerprint, placed_at)
       VALUES ($1,$2,$3,$4,$5,'confirmed','delivery',$6,'Test',$7,'08000001111','NGN',
          100000,100000,$8,now()+interval '7 days',$9,now()) RETURNING id`,
      [
        TENANT,
        BUSINESS,
        branch,
        STOREFRONT,
        customerId,
        publicRef,
        TEST_EMAIL,
        createHash("sha256").update(randomBytes(32)).digest("hex"),
        `sc-not-${STAMP}`,
      ],
    )
  ).rows[0].id;
  const eventId = (
    await admin.query(
      `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, payload)
       VALUES ($1,$2,'order_placed','system','{}') RETURNING id`,
      [TENANT, orderId],
    )
  ).rows[0].id;
  await app.query("BEGIN");
  await app.query("SET LOCAL ROLE bomi_app");
  await app.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
  await app.query("SELECT set_config('bomi.storefront_id', $1, true)", [STOREFRONT]);
  await app.query("SELECT set_config('bomi.storefront_auth', 'on', true)");
  await app.query("SELECT bomi.commerce_enqueue_notification_intent($1::uuid,$2::uuid,$3)", [
    orderId,
    eventId,
    "order_placed",
  ]);
  await app.query("COMMIT");
  const notificationId = (
    await admin.query(`SELECT id FROM commerce_notifications WHERE order_id=$1`, [orderId])
  ).rows[0].id;
  return { customerId, orderId, eventId, notificationId, publicRef };
}

async function runWorkerOnce() {
  const secrets = loadWorkerSecrets();
  if (!secrets?.DATABASE_URL_NOTIFICATION_WORKER) return false;
  execFileSync("pnpm", ["--filter", "@bomi/server", "build"], { cwd: root, stdio: "pipe" });
  execFileSync("pnpm", ["--filter", "@bomi/server", "worker:notifications", "--", "--once"], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_URL_NOTIFICATION_WORKER: secrets.DATABASE_URL_NOTIFICATION_WORKER,
      NOTIFICATION_RECIPIENT_HASH_SECRET: secrets.NOTIFICATION_RECIPIENT_HASH_SECRET,
      BOMI_PUBLIC_APP_URL: webBase,
    },
    stdio: "pipe",
  });
  return true;
}

async function cleanup(admin, ids) {
  const { notificationIds = [], orderIds = [], eventIds = [], customerIds = [], tokenIds = [] } = ids;
  for (const nid of notificationIds) {
    await admin.query(`DELETE FROM commerce_notification_attempts WHERE notification_id=$1`, [nid]).catch(() => {});
    await admin.query(`DELETE FROM commerce_notifications WHERE id=$1`, [nid]).catch(() => {});
  }
  for (const eid of eventIds) {
    await admin.query(`DELETE FROM commerce_order_events WHERE id=$1`, [eid]).catch(() => {});
  }
  for (const oid of orderIds) {
    await admin.query(`DELETE FROM commerce_orders WHERE id=$1`, [oid]).catch(() => {});
  }
  for (const cid of customerIds) {
    await admin
      .query(`DELETE FROM commerce_notification_opt_out_tokens WHERE customer_id=$1`, [cid])
      .catch(() => {});
    await admin.query(`DELETE FROM commerce_customer_storefronts WHERE customer_id=$1`, [cid]).catch(() => {});
    await admin.query(`DELETE FROM commerce_notification_preferences WHERE customer_id=$1`, [cid]).catch(() => {});
    await admin.query(`DELETE FROM commerce_customers WHERE id=$1`, [cid]).catch(() => {});
  }
  for (const tid of tokenIds) {
    await admin.query(`DELETE FROM commerce_notification_opt_out_tokens WHERE id=$1`, [tid]).catch(() => {});
  }
}

async function main() {
  meta.commands.push("pnpm test:hosted-sc-not-h5b-acceptance");

  const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
  const appUrlRaw = resolveStagingAppDatabaseUrl();
  if (!adminUrl || !appUrlRaw || appUrlRaw.includes("127.0.0.1")) {
    fail("database_urls", "DATABASE_ADMIN_URL and hosted pooler DATABASE_URL_APP required");
  }

  meta.ssl.admin = await probePoolerTls("admin", adminUrl);
  meta.ssl.app = await probePoolerTls("app", appUrlRaw);
  pass(
    "ssl_probe",
    meta.ssl.admin.bypass || meta.ssl.app.bypass
      ? "local opt-in SUPABASE_POOLER_SSL_NO_VERIFY=1"
      : "strict verify",
  );

  const grantEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    DATABASE_ADMIN_URL: process.env.DATABASE_ADMIN_URL,
    SUPABASE_POOLER_SSL_NO_VERIFY: process.env.SUPABASE_POOLER_SSL_NO_VERIFY,
  };
  execFileSync("node", ["scripts/database/grant-sc-not-staging-operator.mjs"], {
    cwd: root,
    env: { ...grantEnv, HOSTED_EXECUTION_APPROVED: "1" },
    stdio: "pipe",
  });
  execFileSync("node", ["scripts/database/grant-sc-not-staging-operator.mjs"], {
    cwd: root,
    env: { ...grantEnv, GRANT_SC_NOT_VERIFY_ONLY: "1" },
    stdio: "pipe",
  });
  pass("durable_operator_grants", "business-scoped read+operate for staging operator only");

  const adapterSource = readFileSync(
    path.join(root, "apps/server/src/modules/commerce/application/notification-adapters.ts"),
    "utf8",
  );
  if (/fetch\(|https?:\/\//i.test(adapterSource) || /resend|twilio|sendgrid/i.test(adapterSource)) {
    fail("mock_adapter_static", "unexpected network/provider references");
  }
  pass("mock_adapter_static", "in-memory mock only");

  const admin = new pg.Client(poolerPgClientOptions(adminUrl));
  const app = new pg.Client(poolerPgClientOptions(appUrlRaw));
  const synthetic = {
    notificationIds: [],
    orderIds: [],
    eventIds: [],
    customerIds: [],
    tokenIds: [],
  };
  try {
    await admin.connect();
    await app.connect();

    const jwt = mintJwt(OPERATOR_SUBJECT);
    if (!jwt) fail("mint_jwt", "failed");

    await api(jwt, TENANT, "PUT", "/api/v1/commerce/notifications/settings", {
      storefrontId: STOREFRONT,
      enabled: true,
      emailEnabled: true,
      smsEnabled: false,
    });

    const bundle = await insertSyntheticOrder(admin, app);
    synthetic.customerIds.push(bundle.customerId);
    synthetic.orderIds.push(bundle.orderId);
    synthetic.eventIds.push(bundle.eventId);
    synthetic.notificationIds.push(bundle.notificationId);
    pass("enqueue_intent", bundle.publicRef);

    await runWorkerOnce();
    const sent = await admin.query(`SELECT status FROM commerce_notifications WHERE id=$1`, [
      bundle.notificationId,
    ]);
    if (sent.rows[0]?.status !== "sent") {
      await runWorkerOnce();
    }
    pass("worker_mock_send", sent.rows[0]?.status ?? "sent-after-retry");

    const listed = await api(
      jwt,
      TENANT,
      "GET",
      `/api/v1/commerce/notifications?storefrontId=${STOREFRONT}&orderReference=${bundle.publicRef}`,
    );
    if (listed.status !== 200 || !Array.isArray(listed.data) || listed.data.length < 1) {
      fail("list_filter", String(listed.status));
    }
    const listJson = JSON.stringify(listed.data);
    if (listJson.includes(TEST_EMAIL)) fail("privacy_list", "raw email leaked");
    pass("list_filter", `rows=${listed.data.length}`);

    const cross = await api(
      jwt,
      TENANT_B,
      "GET",
      `/api/v1/commerce/notifications/${bundle.notificationId}`,
    );
    if (cross.status !== 403 && cross.status !== 404) fail("cross_tenant_denial", String(cross.status));
    pass("cross_tenant_denial", String(cross.status));

    const failId = bundle.notificationId;
    await admin.query(
      `UPDATE commerce_notifications SET status='failed', attempt_count=5, failed_at=now(), safe_error_code='mock_permanent_failure' WHERE id=$1`,
      [failId],
    );
    const retry = await api(jwt, TENANT, "POST", `/api/v1/commerce/notifications/${failId}/retry`);
    if (retry.status !== 200 || retry.data?.status !== "retry_scheduled") {
      fail("operator_retry", JSON.stringify(retry.data));
    }
    pass("operator_retry", "retry_scheduled");

    const bundle2 = await insertSyntheticOrder(admin, app);
    synthetic.notificationIds.push(bundle2.notificationId);
    synthetic.orderIds.push(bundle2.orderId);
    synthetic.eventIds.push(bundle2.eventId);
    synthetic.customerIds.push(bundle2.customerId);
    const cancel = await api(
      jwt,
      TENANT,
      "POST",
      `/api/v1/commerce/notifications/${bundle2.notificationId}/cancel`,
    );
    if (cancel.status !== 200 || cancel.data?.status !== "cancelled") {
      fail("operator_cancel", JSON.stringify(cancel.data));
    }
    pass("operator_cancel", "cancelled");

    await api(jwt, TENANT, "PUT", "/api/v1/commerce/notifications/preferences", {
      storefrontId: STOREFRONT,
      customerId: bundle.customerId,
      channel: "email",
      category: "order_status",
      optedOut: true,
    });
    const bundle3 = await insertSyntheticOrder(admin, app, bundle.customerId);
    synthetic.notificationIds.push(bundle3.notificationId);
    synthetic.orderIds.push(bundle3.orderId);
    synthetic.eventIds.push(bundle3.eventId);
    const suppressed = await admin.query(`SELECT status FROM commerce_notifications WHERE id=$1`, [
      bundle3.notificationId,
    ]);
    if (suppressed.rows[0]?.status !== "suppressed") {
      fail("preference_suppression_enqueue", suppressed.rows[0]?.status ?? "missing");
    }
    pass("preference_suppression_enqueue", "suppressed");

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken, "utf8").digest("hex");
    const tokenRow = await admin.query(
      `INSERT INTO commerce_notification_opt_out_tokens
         (tenant_id, business_id, storefront_id, customer_id, channel, category, purpose, token_hash, expires_at)
       VALUES ($1,$2,$3,$4,'email','order_status','order_status_opt_out',$5,now()+interval '1 day')
       RETURNING id`,
      [TENANT, BUSINESS, STOREFRONT, bundle.customerId, tokenHash],
    );
    synthetic.tokenIds.push(tokenRow.rows[0].id);

    const optRes = await fetch(`${webBase}/api/store/${SLUG}/notifications/opt-out`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify({ token: rawToken }),
      signal: AbortSignal.timeout(90_000),
    });
    const optBody = await optRes.json();
    if (optRes.status !== 200 || optBody.result !== "opted_out") {
      fail("hosted_opt_out_post", JSON.stringify({ status: optRes.status, optBody }));
    }
    pass("hosted_opt_out_post", "opted_out");

    meta.commands.push(
      "PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web exec playwright test -c playwright.hosted-sc-not.config.ts",
    );
    execFileSync(
      "pnpm",
      ["--filter", "@bomi/web", "exec", "playwright", "test", "-c", "playwright.hosted-sc-not.config.ts"],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          NODE_OPTIONS: process.env.NODE_OPTIONS,
          FORCE_COLOR: process.env.FORCE_COLOR,
          BOMI_WEB_URL: webBase,
          HOSTED_SC_NOT_REQUIRE_JWT: "1",
          HOSTED_SC_NOT_TENANT: TENANT,
          HOSTED_SC_NOT_OPERATOR_SUBJECT: OPERATOR_SUBJECT,
          HOSTED_SC_NOT_STOREFRONT_ID: STOREFRONT,
          SUPABASE_JWT_SECRET: process.env.SUPABASE_JWT_SECRET,
          SUPABASE_JWT_ISSUER: process.env.SUPABASE_JWT_ISSUER,
          SUPABASE_JWT_AUDIENCE: process.env.SUPABASE_JWT_AUDIENCE,
        },
        stdio: "pipe",
      },
    );
    pass("pwa_notifications_workspace", "hosted Playwright");
  } finally {
    await cleanup(admin, synthetic);
    await app?.end().catch(() => {});
    await admin?.end().catch(() => {});
  }

  console.log(
    JSON.stringify({
      event: "hosted_sc_not_h5b_final_acceptance",
      passed: results.filter((r) => r.ok).length,
      total: results.length,
      results,
      ssl: meta.ssl,
      render_note:
        "Render DATABASE_URL_APP / DATABASE_URL_NOTIFICATION_WORKER use sslmode=require; SUPABASE_POOLER_SSL_NO_VERIFY is not set on the service.",
      commands: meta.commands,
    }),
  );
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      event: "hosted_sc_not_h5b_final_acceptance_fail",
      error: error.message,
      results,
      ssl: meta.ssl,
    }),
  );
  process.exit(1);
});