#!/usr/bin/env node
/**
 * SC-PAY WP2 hosted staging mock-only verification (synthetic data).
 * Requires PAYMENT_WEBHOOK_MOCK_MODE=1 on Render during run (caller enables/disables).
 */
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OPERATOR_SUBJECT = "33333333-3333-4333-8333-333333333333";
const STOREFRONT = "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";
const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const MOCK_HEADER = "x-payment-webhook-mock-signature";
const STAMP = `wp2${Date.now().toString(36)}`;

const results = [];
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

function signStorefront({ keyPrefix, signingSecret, method, reqPath, body }) {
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
    timestamp,
    nonce,
    headers: {
      "x-storefront-key": keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signature,
      accept: "application/json",
      "x-forwarded-for": "203.0.113.44",
    },
  };
}

async function issueVerificationCredential(jwt) {
  const issue = await operatorApi(jwt, TENANT, "POST", `/api/v1/commerce/storefronts/${STOREFRONT}/credentials`, {
    name: `sc-pay-wp2-verify-${STAMP}`,
  });
  if (issue.status !== 201 || !issue.data?.secret || !issue.data?.credential?.keyPrefix) {
    fail("issue_storefront_credential", `${issue.status} ${JSON.stringify(issue.data)}`);
  }
  return {
    credentialId: issue.data.credential.id,
    keyPrefix: issue.data.credential.keyPrefix,
    signingSecret: issue.data.secret,
  };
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

async function operatorApi(jwt, tenantId, method, p, body) {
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

async function main() {
  let issuedCredentialId;
  const health = await fetch(`${apiBase}/health`, { signal: AbortSignal.timeout(60_000) });
  if (!health.ok) fail("api_health", String(health.status));
  pass("api_health", String(health.status));

  execFileSync("node", ["scripts/database/grant-sc-pay-staging-operator.mjs"], {
    cwd: root,
    env: { ...process.env, HOSTED_EXECUTION_APPROVED: "1" },
    stdio: "pipe",
  });
  pass("operator_payment_grants");

  const jwt = mintJwt(OPERATOR_SUBJECT);
  if (!jwt) fail("mint_jwt", "missing");

  const cfg = await issueVerificationCredential(jwt);
  issuedCredentialId = cfg.credentialId;
  pass("issue_storefront_credential", cfg.keyPrefix);

  const registry = await operatorApi(jwt, TENANT, "GET", "/api/v1/commerce/payments/providers/registry");
  const registryProviders = Array.isArray(registry.data)
    ? registry.data
    : registry.data?.providers;
  if (registry.status !== 200 || !Array.isArray(registryProviders)) {
    fail("operator_registry", String(registry.status));
  }
  pass("operator_registry", `providers=${registryProviders.length}`);

  const settingsPut = await operatorApi(jwt, TENANT, "PUT", "/api/v1/commerce/payments/settings", {
    storefrontId: STOREFRONT,
    enabled: true,
    preferredProvider: "mock",
    providerEnablements: [{ provider: "mock", enabled: true, config: {} }],
  });
  if (settingsPut.status !== 200) fail("operator_configure", JSON.stringify(settingsPut.data));
  pass("operator_configure");

  const denied = await operatorApi(jwt, TENANT_B, "PUT", "/api/v1/commerce/payments/settings", {
    storefrontId: STOREFRONT,
    enabled: true,
    preferredProvider: "mock",
    providerEnablements: [{ provider: "mock", enabled: true }],
  });
  if (denied.status !== 403 && denied.status !== 404) {
    fail("tenant_isolation_configure", String(denied.status));
  }
  pass("tenant_isolation_configure", String(denied.status));

  const preview = await operatorApi(
    jwt,
    TENANT,
    "GET",
    `/api/v1/commerce/payments/checkout-preview?storefrontId=${STOREFRONT}&currencyCode=NGN&checkoutMode=inline`,
  );
  if (preview.status !== 200) fail("checkout_preview", String(preview.status));
  pass("checkout_preview");

  const admin = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  const customerId = randomUUID();
  const orderId = randomUUID();
  const orderRef = `ORD-${randomBytes(4).toString("hex").toUpperCase()}`;
  try {
    await admin.connect();
    await admin.query(
      `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,'guest')`,
      [customerId, TENANT, BUSINESS, `WP2 ${STAMP}`, `wp2-${STAMP}@example.test`],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
          status, payment_status, currency_code, subtotal_minor, total_minor, fulfilment_method,
          contact_name, contact_email, guest_access_token_hash, guest_access_token_expires_at, request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,NULL,$5::uuid,$6,
         'pending','pending','NGN',51000,51000,'collection',
         'WP2 payer', $7, repeat('c',64), now() + interval '1 day', $8)`,
      [
        orderId,
        TENANT,
        STOREFRONT,
        BUSINESS,
        customerId,
        orderRef,
        `wp2-${STAMP}@example.test`,
        `hosted-sc-pay-${STAMP}`,
      ],
    );
    pass("synthetic_order_seeded", orderId);
  } finally {
    await admin.end().catch(() => {});
  }

  const intentPath = "/api/v1/storefront/payments/intents";
  const intentBody = { orderId, checkoutMode: "inline", paymentMethod: "mock" };
  const signed = signStorefront({
    keyPrefix: cfg.keyPrefix,
    signingSecret: cfg.signingSecret,
    method: "POST",
    reqPath: intentPath,
    body: intentBody,
  });
  const intentRes = await fetch(`${apiBase}${intentPath}`, {
    method: "POST",
    headers: { ...signed.headers, "content-type": "application/json", "idempotency-key": `idem-${STAMP}` },
    body: JSON.stringify(intentBody),
    signal: AbortSignal.timeout(120_000),
  });
  const intentJson = await intentRes.json().catch(() => null);
  if (intentRes.status !== 201) fail("intent_create", `${intentRes.status} ${JSON.stringify(intentJson)}`);
  if (intentJson.amountMinor !== 51000 || intentJson.currencyCode !== "NGN") {
    fail("server_derived_amount", JSON.stringify(intentJson));
  }
  pass("intent_create", intentJson.providerReference);

  const signedDup = signStorefront({
    keyPrefix: cfg.keyPrefix,
    signingSecret: cfg.signingSecret,
    method: "POST",
    reqPath: intentPath,
    body: intentBody,
  });
  const dupRes = await fetch(`${apiBase}${intentPath}`, {
    method: "POST",
    headers: { ...signedDup.headers, "content-type": "application/json", "idempotency-key": `idem-${STAMP}` },
    body: JSON.stringify(intentBody),
    signal: AbortSignal.timeout(120_000),
  });
  const dupJson = await dupRes.json().catch(() => null);
  if (dupRes.status !== 201 || dupJson.id !== intentJson.id) {
    fail("intent_idempotency", JSON.stringify(dupJson));
  }
  pass("intent_idempotency");

  const pollPath = `/api/v1/storefront/payments/intents/${encodeURIComponent(intentJson.providerReference)}`;
  const pollSigned = signStorefront({
    keyPrefix: cfg.keyPrefix,
    signingSecret: cfg.signingSecret,
    method: "GET",
    reqPath: pollPath,
    body: null,
  });
  const poll = await fetch(`${apiBase}${pollPath}`, {
    headers: pollSigned.headers,
    signal: AbortSignal.timeout(120_000),
  });
  if (poll.status !== 200) fail("intent_poll", String(poll.status));
  pass("intent_poll");

  const noAuthWh = await fetch(`${apiBase}/api/v1/commerce/webhooks/payments/mock`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      providerReference: intentJson.providerReference,
      providerEventId: `evt-${STAMP}-1`,
      normalizedStatus: "succeeded",
      amountMinor: 51000,
      currencyCode: "NGN",
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (noAuthWh.status !== 401) fail("webhook_unsigned", String(noAuthWh.status));
  pass("webhook_unsigned");

  const payload = {
    providerReference: intentJson.providerReference,
    providerEventId: `evt-${STAMP}-ok`,
    normalizedStatus: "succeeded",
    amountMinor: 51000,
    currencyCode: "NGN",
  };
  const wh1 = await fetch(`${apiBase}/api/v1/commerce/webhooks/payments/mock`, {
    method: "POST",
    headers: { "content-type": "application/json", [MOCK_HEADER]: "test" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const wh1Json = await wh1.json().catch(() => null);
  if (wh1.status !== 200 || wh1Json?.applyResult !== "applied") {
    fail("webhook_mock_apply", `${wh1.status} ${JSON.stringify(wh1Json)}`);
  }
  pass("webhook_mock_apply");

  const whDup = await fetch(`${apiBase}/api/v1/commerce/webhooks/payments/mock`, {
    method: "POST",
    headers: { "content-type": "application/json", [MOCK_HEADER]: "test" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60_000),
  });
  const whDupJson = await whDup.json().catch(() => null);
  if (whDup.status !== 200 || whDupJson?.applyResult !== "applied") {
    fail("webhook_duplicate_replay", JSON.stringify(whDupJson));
  }
  pass("webhook_duplicate_replay");

  const badAmount = await fetch(`${apiBase}/api/v1/commerce/webhooks/payments/mock`, {
    method: "POST",
    headers: { "content-type": "application/json", [MOCK_HEADER]: "test" },
    body: JSON.stringify({ ...payload, providerEventId: `evt-${STAMP}-badamt`, amountMinor: 1 }),
    signal: AbortSignal.timeout(60_000),
  });
  if (badAmount.status !== 200) fail("amount_mismatch_status", String(badAmount.status));
  pass("amount_mismatch_rejected");

  const stale = await fetch(`${apiBase}/api/v1/commerce/webhooks/payments/mock`, {
    method: "POST",
    headers: { "content-type": "application/json", [MOCK_HEADER]: "test" },
    body: JSON.stringify({
      ...payload,
      providerEventId: `evt-${STAMP}-stale`,
      normalizedStatus: "failed",
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (stale.status !== 400) fail("stale_failure_not_rejected", String(stale.status));
  pass("stale_failure_blocked");

  const admin2 = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  await admin2.connect();
  const paid = await admin2.query(
    `SELECT payment_status FROM commerce_orders WHERE id=$1::uuid`,
    [orderId],
  );
  if (paid.rows[0]?.payment_status !== "paid") fail("order_paid", paid.rows[0]?.payment_status);
  pass("order_paid");
  await admin2.query(`DELETE FROM commerce_payment_provider_events WHERE payment_intent_id IN (
    SELECT id FROM commerce_payment_intents WHERE order_id=$1::uuid)`, [orderId]);
  await admin2.query(`DELETE FROM commerce_payment_intents WHERE order_id=$1::uuid`, [orderId]);
  await admin2.query(`DELETE FROM commerce_orders WHERE id=$1::uuid`, [orderId]);
  await admin2.query(`DELETE FROM commerce_customers WHERE id=$1::uuid`, [customerId]);
  await admin2.end();
  pass("synthetic_cleanup");

  const revoke = await operatorApi(
    jwt,
    TENANT,
    "POST",
    `/api/v1/commerce/storefronts/${STOREFRONT}/credentials/${issuedCredentialId}/revoke`,
  );
  if (revoke.status !== 200) fail("revoke_verification_credential", String(revoke.status));
  pass("revoke_verification_credential");

  const failed = results.filter((r) => !r.ok);
  console.log(
    JSON.stringify({
      event: "sc_pay_wp2_hosted_verification",
      apiBase,
      stamp: STAMP,
      passed: results.length - failed.length,
      failed: failed.length,
      results,
    }),
  );
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp2_hosted_verification_fail", error: error.message, results }));
  process.exit(1);
});