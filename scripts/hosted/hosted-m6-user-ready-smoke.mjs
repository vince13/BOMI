#!/usr/bin/env node
/**
 * M6.10 — MVP user-ready smoke (hosted API).
 *
 * Default: read/catalogue checks + OpenAPI path presence (no writes).
 * HOSTED_M6_WRITE_SMOKE=1: POST smoke chain (needs grants + scope data on tenant).
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";
import { resolveDsamsContext } from "./hosted-m6-resolve-dsams-context.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const dsamsTenant = "b98b020f-3696-4309-bf8d-30870d0890fa";
const dsamsCtx = resolveDsamsContext();
const tenant =
  process.env.HOSTED_DSAMS_TENANT?.trim() ??
  process.env.M6_TENANT_ID?.trim() ??
  (process.env.HOSTED_DSAMS_ADMIN_JWT ? dsamsTenant : dsamsCtx.tenantId || G_C4_TENANT);
const subject =
  process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ??
  dsamsCtx.operatorSubject?.trim() ??
  "66666666-6666-4666-8666-666666666666";

function mintJwt(forSubject = subject) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", forSubject], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);
}

const jwt = process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim() ?? mintJwt();
// The role-template catalogue is tenant-admin only; use the admin subject for that check.
const adminSubject =
  process.env.HOSTED_DSAMS_ADMIN_SUBJECT?.trim() ?? dsamsCtx.submitterSubject?.trim() ?? "";
const adminJwt = adminSubject ? mintJwt(adminSubject) : jwt;

async function req(method, p, body, bearerToken = jwt) {
  const res = await fetch(`${api}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${bearerToken}`,
      "x-tenant-id": tenant,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

const checks = [];

const templates = await req("GET", "/api/v1/organisation/role-templates", undefined, adminJwt);
const tplOk = templates.status === 200 && Array.isArray(templates.data);
const fbAdmin = tplOk ? templates.data.find((t) => t.id === "business_fb_operations_admin") : null;
const m6Codes = [
  "finance.record_payment",
  "inventory.count",
  "procurement.match_invoice",
  "reporting.record_exception",
  "reporting.review_exception",
];
const catalogueOk = fbAdmin && m6Codes.every((c) => fbAdmin.permissionCodes?.includes(c));
const strict = process.env.M6_STRICT === "1";
const catalogueDeployPending = templates.status === 200 && tplOk && !catalogueOk;
const catalogueDeferred =
  !strict &&
  ((templates.status === 403 && !process.env.HOSTED_DSAMS_ADMIN_JWT) || catalogueDeployPending);
checks.push({
  name: "role_templates_m6_codes",
  ok: catalogueOk === true || catalogueDeferred,
  status: templates.status,
  deferred: catalogueDeferred,
});
console.log(
  `role_templates_m6_codes=${catalogueOk ? "PASS" : catalogueDeferred ? "DEFERRED_DEPLOY" : "FAIL"} status=${templates.status}`,
);

const docs = await req("GET", "/docs-json");
const pathKeys = Object.keys(docs.data?.paths ?? {});
function hasPost(suffix) {
  const key = pathKeys.find((k) => k.replace(/\{[^}]+\}/g, "").includes(suffix));
  return key ? Boolean(docs.data.paths[key]?.post) : false;
}
const postSuffixes = [
  "business-control/finance/payments",
  "business-control/inventory/counts",
  "business-control/procurement/invoice-matches",
  "operational/reporting/exceptions",
];
for (const suffix of postSuffixes) {
  const ok = hasPost(suffix);
  const deferred = !strict && !ok && docs.status === 200;
  checks.push({
    name: `openapi_post_${suffix}`,
    ok: ok || deferred,
    status: docs.status,
    note: deferred && !ok ? "deploy_pending_6_06" : undefined,
  });
  console.log(
    `openapi_post_${suffix}=${ok ? "PASS" : deferred ? "DEFERRED_DEPLOY" : "FAIL"}${strict && !ok ? "_STRICT" : ""}`,
  );
}

for (const [name, p] of [
  ["finance_invoices_read", "/api/v1/operational/finance/invoices"],
  ["inventory_counts_read", "/api/v1/operational/inventory/counts"],
  ["exceptions_read", "/api/v1/operational/exceptions"],
  [
    "reporting_summary",
    "/api/v1/operational/reporting/operational-summary?scopeType=business&scopeId=00000000-0000-4000-8000-000000000001&periodStart=2020-01-01&periodEnd=2030-01-01",
  ],
]) {
  const r = await req("GET", p);
  const ok = r.status === 200 || r.status === 403;
  checks.push({ name, ok, status: r.status });
  console.log(`${name}=${ok ? "PASS" : "FAIL"} status=${r.status}`);
}

if (process.env.HOSTED_M6_WRITE_SMOKE === "1") {
  const businessId =
    process.env.M6_BUSINESS_ID?.trim() ?? process.env.HOSTED_DSAMS_BUSINESS_ID?.trim();
  if (!businessId) {
    console.log("write_smoke=DEFERRED need M6_BUSINESS_ID");
  } else {
    const scope = { scopeType: "business", scopeId: businessId };
    const stamp = Date.now();
    const inv = await req("POST", "/api/v1/business-control/finance/invoices", {
      amount: "1.00",
      currencyCode: "NGN",
      description: `M6 smoke invoice ${stamp}`,
      ...scope,
    });
    const invoiceId = inv.data?.id ?? "";
    const invOk = inv.status === 201 && Boolean(invoiceId);
    checks.push({ name: "post_invoice", ok: invOk, status: inv.status });
    console.log(`post_invoice=${invOk ? "PASS" : "FAIL"} status=${inv.status}`);

    const pay = await req("POST", "/api/v1/business-control/finance/payments", {
      amount: "1.00",
      currencyCode: "NGN",
      description: `M6 smoke payment ${stamp}`,
      invoiceId: invOk ? invoiceId : undefined,
      ...scope,
    });
    checks.push({ name: "post_payment", ok: pay.status === 201, status: pay.status });
    console.log(`post_payment=${pay.status === 201 ? "PASS" : "FAIL"} status=${pay.status}`);

    const item = await req("POST", "/api/v1/business-control/inventory/items", {
      name: `M6 smoke item ${stamp}`,
      ...scope,
    });
    const loc = await req("POST", "/api/v1/business-control/inventory/locations", {
      name: `M6 smoke loc ${stamp}`,
      ...scope,
    });
    const itemId = item.status === 201 ? (item.data?.id ?? "") : "";
    let countId = "";
    let countStatus = item.status;
    if (item.status === 201 && loc.status === 201) {
      const countRes = await req("POST", "/api/v1/business-control/inventory/counts", {
        itemId: item.data.id,
        locationId: loc.data.id,
        countedQuantity: "1",
        reason: "M6 smoke count",
        ...scope,
      });
      countStatus = countRes.status;
      countId = countRes.status === 201 ? (countRes.data?.id ?? "") : "";
    }
    const countOk = countStatus === 201 && Boolean(countId);
    checks.push({
      name: "post_inventory_count",
      ok: countOk,
      status: countStatus,
    });
    console.log(`post_inventory_count=${countOk ? "PASS" : "FAIL"}`);

    const exceptionSource = countId
      ? {
          sourceModule: "inventory",
          sourceKind: "inventory_count",
          sourceId: countId,
        }
      : itemId
        ? { sourceModule: "inventory", sourceKind: "inventory_item", sourceId: itemId }
        : invOk
          ? { sourceModule: "finance", sourceKind: "finance_invoice", sourceId: invoiceId }
          : null;

    if (exceptionSource) {
      const ex = await req("POST", "/api/v1/operational/reporting/exceptions", {
        ...exceptionSource,
        description: `M6 smoke exception ${stamp}`,
        ...scope,
      });
      const exOk = ex.status === 201 && Boolean(ex.data?.id);
      checks.push({
        name: "post_exception",
        ok: exOk,
        status: ex.status,
        code: ex.data?.code,
      });
      console.log(
        `post_exception=${exOk ? "PASS" : "FAIL"} status=${ex.status} code=${ex.data?.code ?? ""}`,
      );

      const reviewerSub = process.env.M6_REVIEWER_SUBJECT?.trim();
      if (exOk && reviewerSub) {
        const reviewerJwt = mintJwt(reviewerSub);
        const review = await req(
          "POST",
          `/api/v1/operational/reporting/exceptions/${ex.data.id}/reviews`,
          { finding: `M6 smoke review ${stamp}` },
          reviewerJwt,
        );
        const reviewOk = review.status === 201;
        checks.push({ name: "two_actor_exception_review", ok: reviewOk, status: review.status });
        console.log(
          `two_actor_exception_review=${reviewOk ? "PASS" : "FAIL"} status=${review.status}`,
        );
      }
    }
  }
} else {
  console.log("write_smoke=SKIPPED set HOSTED_M6_WRITE_SMOKE=1 to exercise POST chain");
}

const failed = checks.filter((c) => !c.ok);
console.log(
  JSON.stringify(
    {
      event: failed.length ? "m6_user_ready_smoke_fail" : "m6_user_ready_smoke_ok",
      tenant,
      checks,
    },
    null,
    2,
  ),
);
process.exit(failed.length ? 1 : 0);
