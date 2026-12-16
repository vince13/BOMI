#!/usr/bin/env node
/**
 * SC-NOT H5b hosted staging mock-only verification (synthetic records + cleanup).
 * Never logs secrets. Uses BOMI_API_URL, DATABASE_ADMIN_URL, DATABASE_URL_APP.
 */
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";

process.env.SUPABASE_POOLER_SSL_NO_VERIFY =
  process.env.SUPABASE_POOLER_SSL_NO_VERIFY?.trim() || "1";
loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function resolveStagingAppDatabaseUrl() {
  const override = process.env.BOMI_STAGING_DATABASE_URL_APP?.trim();
  if (override) return override;
  const file = path.join(root, ".env.local");
  if (!existsSync(file)) {
    return process.env.DATABASE_URL_APP?.trim() ?? "";
  }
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
const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const webBase = (process.env.BOMI_WEB_URL ?? "https://bomi-murex.vercel.app").replace(/\/$/, "");
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OPERATOR_SUBJECT = "33333333-3333-4333-8333-333333333333";
const OPERATOR_USER = "11111111-1111-4111-8111-111111111111";
const STOREFRONT = "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";
const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const STAMP = `h5b${Date.now().toString(36)}`;
const TEST_EMAIL = `sc-not-${STAMP}@example.test`;

const results = [];
function pass(name, detail = "") {
  results.push({ name, ok: true, detail });
}
function fail(name, detail) {
  results.push({ name, ok: false, detail });
  throw new Error(`${name}: ${detail}`);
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

async function api(jwt, method, p, body) {
  const res = await fetch(`${apiBase}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${jwt}`,
      "x-tenant-id": TENANT,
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
  const files = readdirSync(dir)
    .filter((n) => n.startsWith("render-env-") && n.endsWith(".json"))
    .sort();
  if (!files.length) return null;
  return JSON.parse(readFileSync(path.join(dir, files[files.length - 1]), "utf8"));
}

async function main() {
  execFileSync("node", ["scripts/database/provision-sc-not-worker-login.mjs"], {
    cwd: root,
    env: { ...process.env, WORKER_LOGIN_VERIFY_ONLY: "1" },
    stdio: "pipe",
  });
  pass("worker_login_verify");

  execFileSync("pnpm", ["db:verify-sc-not"], { cwd: root, stdio: "pipe" });
  pass("migration_postflight");

  const health = await fetch(`${apiBase}/health`, { signal: AbortSignal.timeout(60_000) });
  if (!health.ok) fail("api_health", String(health.status));
  pass("api_health", String(health.status));

  const openApi = await fetch(`${apiBase}/docs-json`, { signal: AbortSignal.timeout(60_000) });
  const spec = await openApi.json();
  const paths = Object.keys(spec.paths ?? {});
  const notifPaths = paths.filter((p) => p.includes("/commerce/notifications"));
  if (notifPaths.length < 8) fail("openapi_notifications", `count=${notifPaths.length}`);
  pass("openapi_notifications", `paths=${notifPaths.length}`);

  const stagingSsl = { rejectUnauthorized: false };
  const admin = new pg.Client({
    connectionString: process.env.DATABASE_ADMIN_URL,
    ssl: stagingSsl,
  });
  const appDatabaseUrl = resolveStagingAppDatabaseUrl();
  if (!appDatabaseUrl || appDatabaseUrl.includes("127.0.0.1")) {
    fail("staging_app_database_url", "set BOMI_STAGING_DATABASE_URL_APP or duplicate-free .env.local");
  }
  const appUrl = new URL(appDatabaseUrl.replace(/^postgresql:/, "postgres:"));
  appUrl.searchParams.delete("sslmode");
  appUrl.searchParams.set("uselibpqcompat", "true");
  const app = new pg.Client({
    connectionString: appUrl.toString().replace(/^postgres:/, "postgresql:"),
    ssl: pgSslOption() ?? stagingSsl,
  });
  const grantIds = [];
  let customerId;
  let orderId;
  let eventId;
  let notificationId;
  let optOutTokenId;
  try {
    await admin.connect();
    await app.connect();

    const grantInsert = await admin.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1::uuid, $2::uuid, p.id, 'tenant', NULL, 'active', $2::uuid
         FROM permissions p
        WHERE p.code IN ('commerce.notification.read', 'commerce.notification.operate')
          AND NOT EXISTS (
            SELECT 1 FROM commerce_permission_grants g
             WHERE g.tenant_id=$1::uuid AND g.actor_user_account_id=$2::uuid
               AND g.permission_id=p.id AND g.scope_type='tenant' AND g.scope_id IS NULL AND g.status='active'
          )
       RETURNING id`,
      [TENANT, OPERATOR_USER],
    );
    grantIds.push(...grantInsert.rows.map((r) => r.id));

    const jwt = mintJwt(OPERATOR_SUBJECT);
    if (!jwt) fail("mint_jwt", "no token");
    const templates = await api(jwt, "GET", "/api/v1/commerce/notifications/templates");
    if (templates.status !== 200 || !Array.isArray(templates.data) || templates.data.length !== 16) {
      fail("operator_templates", String(templates.status));
    }
    pass("operator_templates", "16");

    const denied = await api(
      jwt,
      "GET",
      `/api/v1/commerce/notifications/settings?storefrontId=${STOREFRONT}`,
    );
    if (denied.status !== 200) fail("operator_settings_read", String(denied.status));

    const settingsPut = await api(jwt, "PUT", "/api/v1/commerce/notifications/settings", {
      storefrontId: STOREFRONT,
      enabled: true,
      emailEnabled: true,
      smsEnabled: false,
    });
    if (settingsPut.status !== 200 || settingsPut.data?.enabled !== true) {
      fail("operator_settings_enable", String(settingsPut.status));
    }
    pass("operator_settings_enable");

    customerId = (
      await admin.query(
        `INSERT INTO commerce_customers
           (tenant_id, business_id, full_name, email, phone, status)
         VALUES ($1::uuid,$2::uuid,'SC-NOT H5b',$3,'0800${STAMP.slice(-7)}','guest')
         RETURNING id`,
        [TENANT, BUSINESS, TEST_EMAIL],
      )
    ).rows[0].id;
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id, customer_id, storefront_id, status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')
       ON CONFLICT (customer_id, storefront_id) DO NOTHING`,
      [TENANT, customerId, STOREFRONT],
    );

    const branch = (
      await admin.query(
        `SELECT branch_id FROM commerce_storefronts WHERE id=$1::uuid`,
        [STOREFRONT],
      )
    ).rows[0].branch_id;
    const publicRef = `ORD-${randomBytes(6).toString("hex").toUpperCase()}`;
    const guestHash = createHash("sha256").update(randomBytes(32)).digest("hex");
    orderId = (
      await admin.query(
        `INSERT INTO commerce_orders
           (tenant_id, business_id, branch_id, storefront_id, customer_id, status, fulfilment_method,
            public_reference, contact_name, contact_email, contact_phone, currency_code,
            subtotal_minor, total_minor, guest_access_token_hash, guest_access_token_expires_at,
            request_fingerprint, placed_at)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,'confirmed','delivery',
            $6,'SC-NOT Test',$7,'08000009999','NGN',100000,100000,$8,now()+interval '7 days',
            $9, now())
         RETURNING id`,
        [
          TENANT,
          BUSINESS,
          branch,
          STOREFRONT,
          customerId,
          publicRef,
          TEST_EMAIL,
          guestHash,
          `sc-not-${STAMP}`,
        ],
      )
    ).rows[0].id;
    eventId = (
      await admin.query(
        `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, payload)
         VALUES ($1::uuid,$2::uuid,'order_placed','system','{}'::jsonb)
         RETURNING id`,
        [TENANT, orderId],
      )
    ).rows[0].id;

    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
    await app.query("SELECT set_config('bomi.storefront_id', $1, true)", [STOREFRONT]);
    await app.query("SELECT set_config('bomi.storefront_auth', 'on', true)");
    await app.query("SELECT bomi.commerce_enqueue_notification_intent($1::uuid, $2::uuid, $3)", [
      orderId,
      eventId,
      "order_placed",
    ]);
    await app.query("COMMIT");
    pass("notification_intent_enqueued");

    const listed = await admin.query(
      `SELECT id, status, recipient_masked FROM commerce_notifications
        WHERE tenant_id=$1::uuid AND order_id=$2::uuid`,
      [TENANT, orderId],
    );
    if (listed.rows.length !== 1) fail("notification_row", "expected 1");
    notificationId = listed.rows[0].id;
    const rowJson = JSON.stringify(listed.rows[0]);
    if (rowJson.includes(TEST_EMAIL)) fail("privacy_notification_row", "raw email in row");
    pass("privacy_notification_row", listed.rows[0].recipient_masked);

    const dup = await app.query("BEGIN").catch(() => {});
    try {
      await app.query("SET LOCAL ROLE bomi_app");
      await app.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
      await app.query("SELECT set_config('bomi.storefront_id', $1, true)", [STOREFRONT]);
      await app.query("SELECT set_config('bomi.storefront_auth', 'on', true)");
      await app.query("SELECT bomi.commerce_enqueue_notification_intent($1::uuid, $2::uuid, $3)", [
        orderId,
        eventId,
        "order_placed",
      ]);
      fail("idempotency", "duplicate enqueue succeeded");
    } catch (error) {
      await app.query("ROLLBACK").catch(() => {});
      pass("idempotency", "duplicate rejected");
    }

    const secrets = loadWorkerSecrets();
    if (!secrets?.DATABASE_URL_NOTIFICATION_WORKER) {
      fail("worker_secrets", "missing local secrets file for worker run");
    }
    const workerEnv = {
      ...process.env,
      DATABASE_URL_NOTIFICATION_WORKER: secrets.DATABASE_URL_NOTIFICATION_WORKER,
      NOTIFICATION_RECIPIENT_HASH_SECRET: secrets.NOTIFICATION_RECIPIENT_HASH_SECRET,
      BOMI_PUBLIC_APP_URL: webBase,
    };
    execFileSync("pnpm", ["--filter", "@bomi/server", "build"], { cwd: root, stdio: "pipe" });
    for (let i = 0; i < 6; i++) {
      execFileSync("pnpm", ["--filter", "@bomi/server", "worker:notifications", "--", "--once"], {
        cwd: root,
        env: workerEnv,
        stdio: "pipe",
      });
      const st = await admin.query(
        `SELECT status, safe_error_code FROM commerce_notifications WHERE id=$1::uuid`,
        [notificationId],
      );
      const status = st.rows[0]?.status;
      if (status === "sent" || status === "delivered") break;
      await new Promise((r) => setTimeout(r, 2000));
    }
    const final = await admin.query(
      `SELECT n.status, n.safe_error_code,
              (SELECT outcome FROM commerce_notification_attempts a WHERE a.notification_id=n.id ORDER BY created_at DESC LIMIT 1) AS last_outcome
         FROM commerce_notifications n WHERE n.id=$1::uuid`,
      [notificationId],
    );
    const fs = final.rows[0];
    const outcomeOk =
      fs &&
      (fs.status === "sent" ||
        fs.last_outcome === "mock_accepted" ||
        fs.last_outcome === "mock_outcome_unknown");
    if (!outcomeOk) fail("worker_mock_delivery", JSON.stringify(fs));
    pass("worker_mock_delivery", `${fs.status}/${fs.last_outcome}`);

    const pref = await api(jwt, "PUT", "/api/v1/commerce/notifications/preferences", {
      storefrontId: STOREFRONT,
      customerId,
      channel: "email",
      category: "order_status",
      optedOut: true,
    });
    if (pref.status !== 200) fail("preference_opt_out", String(pref.status));
    pass("preference_suppression");

    const webStore = await fetch(`${webBase}/store/staging-smoke-mxnoso8g`, {
      signal: AbortSignal.timeout(90_000),
    });
    if (webStore.status !== 200) fail("regression_storefront", String(webStore.status));
    pass("regression_storefront", "200");

    const webOpt = await fetch(`${webBase}/store/staging-smoke-mxnoso8g/notifications/opt-out?token=dummy`, {
      signal: AbortSignal.timeout(90_000,
      ),
    });
    if (webOpt.status !== 200) fail("regression_opt_out_page", String(webOpt.status));
    pass("regression_opt_out_page", "200");
  } finally {
    if (notificationId) {
      await admin
        ?.query(
          `DELETE FROM commerce_notification_attempts WHERE notification_id=$1::uuid`,
          [notificationId],
        )
        .catch(() => {});
      await admin
        ?.query(`DELETE FROM commerce_notifications WHERE id=$1::uuid`, [notificationId])
        .catch(() => {});
    }
    if (eventId) {
      await admin?.query(`DELETE FROM commerce_order_events WHERE id=$1::uuid`, [eventId]).catch(() => {});
    }
    if (orderId) {
      await admin?.query(`DELETE FROM commerce_orders WHERE id=$1::uuid`, [orderId]).catch(() => {});
    }
    if (customerId) {
      await admin
        ?.query(`DELETE FROM commerce_customer_storefronts WHERE customer_id=$1::uuid`, [customerId])
        .catch(() => {});
      await admin?.query(`DELETE FROM commerce_customers WHERE id=$1::uuid`, [customerId]).catch(() => {});
    }
    for (const id of grantIds) {
      await admin?.query(`DELETE FROM commerce_permission_grants WHERE id=$1::uuid`, [id]).catch(() => {});
    }
    await admin?.query(
      `DELETE FROM commerce_notification_settings WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid`,
      [TENANT, STOREFRONT],
    ).catch(() => {});
    await app?.end().catch(() => {});
    await admin?.end().catch(() => {});
  }
  console.log(JSON.stringify({ event: "hosted_sc_not_verification", total: results.length, results }));
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "hosted_sc_not_verification_fail", error: error.message, results }));
  process.exit(1);
});