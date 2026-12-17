#!/usr/bin/env node
/**
 * Focused non-destructive hosted staging regression (SC-INT / SC-ORD read / SC-NOT read / routing).
 * No order creation, no notification settings mutation, no customer/catalogue writes.
 *
 * Run: pnpm test:hosted-storefront-focused-regression
 * Env: BOMI_API_URL, BOMI_WEB_URL (optional overrides); STOREFRONT_TEMPLATE_* from .env.local for signed public API.
 * Optional TLS: SUPABASE_POOLER_SSL_NO_VERIFY=1 (local pooler only).
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadLocalStorefrontTemplateEnv() {
  const file = path.join(root, ".local/storefront-template.env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    const key = t.slice(0, i);
    let value = t.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]?.trim()) process.env[key] = value;
  }
}
loadLocalStorefrontTemplateEnv();

const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const webBase = (process.env.BOMI_WEB_URL ?? "https://bomi-murex.vercel.app").replace(/\/$/, "");
const SLUG = process.env.STOREFRONT_REGRESSION_SLUG?.trim() || "staging-smoke-mxnoso8g";
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OPERATOR_SUBJECT = "33333333-3333-4333-8333-333333333333";
const STOREFRONT = "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";

const results = [];
const meta = {
  recordedAt: new Date().toISOString(),
  gitHead: "",
  apiBase,
  webBase,
  slug: SLUG,
  commands: ["pnpm test:hosted-storefront-focused-regression"],
};

function pass(name, detail = "") {
  results.push({ name, ok: true, detail });
}
function fail(name, detail) {
  results.push({ name, ok: false, detail });
  throw new Error(`${name}: ${detail}`);
}

function canonical(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return "null";
}

function signStorefrontRequest({ keyPrefix, signingSecret, method, path: reqPath, body }) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const bodyCanon =
    body === null || body === undefined
      ? null
      : typeof body === "object" && !Array.isArray(body) && Object.keys(body).length === 0
        ? null
        : body;
  const bodyHash = createHash("sha256").update(canonical(bodyCanon), "utf8").digest("hex");
  const payload = [method.toUpperCase(), reqPath, timestamp, nonce, bodyHash].join("\n");
  const signature = createHmac("sha256", signingSecret).update(payload, "utf8").digest("hex");
  return {
    headers: {
      "x-storefront-key": keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signature,
      accept: "application/json",
    },
  };
}

function templateConfig() {
  const slug = process.env.STOREFRONT_TEMPLATE_SLUG?.trim();
  const keyPrefix = process.env.STOREFRONT_TEMPLATE_KEY_PREFIX?.trim();
  const signingSecret = process.env.STOREFRONT_TEMPLATE_SIGNING_SECRET?.trim();
  if (!slug || !keyPrefix || !signingSecret) return null;
  return { slug, keyPrefix, signingSecret };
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

async function operatorApi(jwt, tenantId, method, p) {
  const res = await fetch(`${apiBase}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${jwt}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
    },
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

async function signedPublicGet(reqPath) {
  const cfg = templateConfig();
  if (!cfg) return { skipped: true, status: 0, data: null };
  const signed = signStorefrontRequest({
    keyPrefix: cfg.keyPrefix,
    signingSecret: cfg.signingSecret,
    method: "GET",
    path: reqPath,
  });
  const res = await fetch(`${apiBase}${reqPath}`, {
    method: "GET",
    headers: signed.headers,
    signal: AbortSignal.timeout(120_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { skipped: false, status: res.status, data };
}

function loadRenderEnvSnapshot() {
  const dir = path.join(root, ".local/sc-not-secrets");
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir)
    .filter((n) => n.startsWith("render-env-") && n.endsWith(".json"))
    .sort();
  if (!files.length) return null;
  const parsed = JSON.parse(readFileSync(path.join(dir, files[files.length - 1]), "utf8"));
  return {
    file: files[files.length - 1],
    NOTIFICATION_EMAIL_PROVIDER: parsed.NOTIFICATION_EMAIL_PROVIDER ?? "(missing)",
    NOTIFICATION_SMS_PROVIDER: parsed.NOTIFICATION_SMS_PROVIDER ?? "(missing)",
    BOMI_NOTIFICATION_WORKER_MODE: parsed.BOMI_NOTIFICATION_WORKER_MODE ?? "(missing)",
    PAYSTACK: parsed.PAYSTACK_SECRET_KEY ? "present" : "absent",
    FLUTTERWAVE: parsed.FLUTTERWAVE_SECRET_KEY ? "present" : "absent",
  };
}

async function webStatus(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(90_000), redirect: "follow" });
  return res.status;
}

async function main() {
  try {
    meta.gitHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    meta.gitHead = "unknown";
  }

  execFileSync("node", ["scripts/database/provision-sc-not-worker-login.mjs"], {
    cwd: root,
    env: { ...process.env, WORKER_LOGIN_VERIFY_ONLY: "1" },
    stdio: "pipe",
  });
  pass("worker_login_verify");

  execFileSync("node", ["scripts/database/grant-sc-not-staging-operator.mjs"], {
    cwd: root,
    env: { ...process.env, GRANT_SC_NOT_VERIFY_ONLY: "1" },
    stdio: "pipe",
  });
  pass("notification_grants_verify");

  const health = await fetch(`${apiBase}/health`, { signal: AbortSignal.timeout(60_000) });
  if (!health.ok) fail("api_health", String(health.status));
  pass("api_health", String(health.status));

  const missingUrl = `${webBase}/store/sc-focused-regression-missing-${Date.now().toString(36)}`;
  const missingStatus = await webStatus(missingUrl);
  if (missingStatus !== 404) fail("routing_unknown_slug", String(missingStatus));
  pass("routing_unknown_slug", "404");

  const malformedStatus = await webStatus(`${webBase}/store/%21%21bad%21%21`);
  if (malformedStatus !== 404) fail("routing_malformed_slug", String(malformedStatus));
  pass("routing_malformed_slug", "404");

  const validUrl = `${webBase}/store/${SLUG}`;
  const validStatus = await webStatus(validUrl);
  if (validStatus !== 200) fail("routing_valid_storefront", String(validStatus));
  pass("routing_valid_storefront", "200");

  const refreshStatus = await webStatus(missingUrl);
  if (refreshStatus !== 404) fail("routing_refresh_missing", String(refreshStatus));
  pass("routing_refresh_missing", "404");

  const refreshValid = await webStatus(validUrl);
  if (refreshValid !== 200) fail("routing_refresh_valid", String(refreshValid));
  pass("routing_refresh_valid", "200");

  const webHtml = await (
    await fetch(validUrl, { signal: AbortSignal.timeout(90_000) })
  ).text();
  if (webHtml.includes("STOREFRONT_TEMPLATE_SIGNING_SECRET")) {
    fail("web_bundle_secrets", "signing secret marker in HTML");
  }
  if (!/storefront|catalogue|product|menu/i.test(webHtml)) {
    fail("web_storefront_content", "expected storefront markers in HTML");
  }
  pass("web_storefront_load", "HTML markers ok");

  const cfg = templateConfig();
  if (!cfg) {
    pass("public_api_catalogue", "skipped: STOREFRONT_TEMPLATE_* not in env");
    pass("public_api_delivery", "skipped");
    pass("public_api_product_media", "skipped");
    pass("public_api_geography", "skipped");
  } else {
    if (cfg.slug !== SLUG) {
      pass("template_slug_note", `env slug=${cfg.slug} regression slug=${SLUG}`);
    }
    const catPath = "/api/v1/storefront/catalogue?limit=5&offset=0";
    const cat = await signedPublicGet(catPath);
    if (cat.status !== 200 || !cat.data?.storefront?.slug) {
      fail("public_api_catalogue", String(cat.status));
    }
    pass("public_api_catalogue", cat.data.storefront.slug);

    const products = cat.data?.products ?? [];
    const withMedia = products.filter(
      (p) => Array.isArray(p.media) && p.media.some((m) => typeof m.url === "string" && m.url.length > 0),
    );
    if (products.length > 0 && withMedia.length === 0) {
      fail("public_api_product_media", "products exist but no public media URLs");
    }
    pass(
      "public_api_product_media",
      products.length ? `products=${products.length} withMedia=${withMedia.length}` : "empty catalogue ok",
    );

    if (products[0]?.slug) {
      const prodPath = `/api/v1/storefront/catalogue/${encodeURIComponent(products[0].slug)}`;
      const prod = await signedPublicGet(prodPath);
      if (prod.status !== 200) fail("public_api_product_detail", String(prod.status));
      pass("public_api_product_detail", products[0].slug);
    } else {
      pass("public_api_product_detail", "skipped: no products");
    }

    const del = await signedPublicGet("/api/v1/storefront/delivery/options");
    if (del.status !== 200 || !Array.isArray(del.data?.methods)) {
      fail("public_api_delivery", String(del.status));
    }
    pass("public_api_delivery", `methods=${del.data.methods.length}`);

    const geo = await signedPublicGet("/api/v1/storefront/geography");
    if (geo.status !== 200 || !Array.isArray(geo.data?.states)) {
      fail("public_api_geography", String(geo.status));
    }
    pass("public_api_geography", `states=${geo.data.states.length}`);
  }

  const jwt = mintJwt(OPERATOR_SUBJECT);
  if (!jwt) fail("mint_jwt", "no token");

  const ordersDenied = await fetch(`${apiBase}/api/v1/commerce/orders?limit=1`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (ordersDenied.status !== 401 && ordersDenied.status !== 403) {
    fail("orders_unauthenticated", String(ordersDenied.status));
  }
  pass("orders_unauthenticated", String(ordersDenied.status));

  const orders = await operatorApi(jwt, TENANT, "GET", "/api/v1/commerce/orders?limit=3");
  if (orders.status !== 200 || !Array.isArray(orders.data)) {
    fail("orders_operator_list", `${orders.status} body=${typeof orders.data}`);
  }
  pass("orders_operator_list", `count=${orders.data.length}`);

  const templates = await operatorApi(jwt, TENANT, "GET", "/api/v1/commerce/notifications/templates");
  if (templates.status !== 200 || !Array.isArray(templates.data) || templates.data.length !== 16) {
    fail("notifications_templates", String(templates.status));
  }
  pass("notifications_templates", "16");

  const listed = await operatorApi(
    jwt,
    TENANT,
    "GET",
    `/api/v1/commerce/notifications?storefrontId=${STOREFRONT}&limit=5`,
  );
  if (listed.status !== 200 || !Array.isArray(listed.data)) {
    fail("notifications_list", `${listed.status} body=${typeof listed.data}`);
  }
  pass("notifications_list", `items=${listed.data.length}`);

  const settings = await operatorApi(
    jwt,
    TENANT,
    "GET",
    `/api/v1/commerce/notifications/settings?storefrontId=${STOREFRONT}`,
  );
  if (settings.status !== 200) fail("notifications_settings_read", String(settings.status));
  pass("notifications_settings_read", settings.data?.enabled === true ? "enabled" : "disabled/default");

  const wrongTenant = await operatorApi(
    jwt,
    TENANT_B,
    "GET",
    `/api/v1/commerce/notifications?storefrontId=${STOREFRONT}&limit=1`,
  );
  if (wrongTenant.status !== 403 && wrongTenant.status !== 404) {
    fail("notifications_tenant_isolation", String(wrongTenant.status));
  }
  pass("notifications_tenant_isolation", String(wrongTenant.status));

  const snap = loadRenderEnvSnapshot();
  if (snap) {
    meta.renderEnvSnapshot = snap;
    const mockOnly =
      snap.NOTIFICATION_EMAIL_PROVIDER === "mock" && snap.NOTIFICATION_SMS_PROVIDER === "mock";
    if (!mockOnly) fail("mock_only_providers", JSON.stringify(snap));
    if (snap.PAYSTACK !== "absent" || snap.FLUTTERWAVE !== "absent") {
      fail("payment_provider_keys", JSON.stringify({ PAYSTACK: snap.PAYSTACK, FLUTTERWAVE: snap.FLUTTERWAVE }));
    }
    pass("mock_only_providers", snap.file);
  } else {
    pass("mock_only_providers", "skipped: no .local/sc-not-secrets render-env snapshot (render.yaml declares mock)");
  }

  const openApi = await fetch(`${apiBase}/docs-json`, { signal: AbortSignal.timeout(60_000) });
  const spec = await openApi.json();
  const payPaths = Object.keys(spec.paths ?? {}).filter((p) => /payment/i.test(p));
  const commercePay = payPaths.filter((p) => p.includes("/commerce/payments") || p.includes("/webhooks/payments"));
  if (commercePay.length < 3) {
    fail("commerce_payment_openapi", `count=${commercePay.length}`);
  }
  pass("commerce_payment_openapi", `paths=${commercePay.length}`);

  const summary = {
    event: "hosted_storefront_focused_regression",
    ok: results.every((r) => r.ok),
    passed: results.filter((r) => r.ok).length,
    total: results.length,
    meta,
    results,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.ok) process.exit(1);
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      event: "hosted_storefront_focused_regression_fail",
      error: error.message,
      meta,
      results,
    }),
  );
  process.exit(1);
});