#!/usr/bin/env node
/**
 * M6 WP6-C — Hosted daily-spine API walkthrough (6.19–6.22).
 * Read spine + finance reconciliation; optional writes when HOSTED_M6_WRITE_SMOKE=1.
 */
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";
import { apiReq, dsamsHttpContext, mintJwt } from "./hosted-m6-http.mjs";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();

const ctx = dsamsHttpContext();
const jwt = process.env.HOSTED_DSAMS_ADMIN_JWT?.trim() ?? (ctx.subject ? mintJwt(ctx.subject) : "");
const scope = ctx.businessId
  ? { scopeType: "business", scopeId: ctx.businessId }
  : null;

const checks = [];
function log(name, ok, extra = {}) {
  checks.push({ name, ok, ...extra });
  console.log(`${name}=${ok ? "PASS" : "FAIL"}${extra.status != null ? ` status=${extra.status}` : ""}`);
}

if (!jwt || !ctx.tenantId) {
  console.log(JSON.stringify({ event: "m6_wp6c_spine_fail", reason: "missing_jwt_or_tenant" }));
  process.exit(1);
}

const spineGets = [
  ["people_workforce_members", "/api/v1/workforce/members"],
  ["organisation_legal_entities", "/api/v1/organisation/legal-entities"],
  ["onboarding_sessions", "/api/v1/onboarding"],
  ["fb_menus", "/api/v1/operational/fb/menus"],
  ["procurement_suppliers", "/api/v1/operational/procurement/suppliers"],
  ["inventory_stock_levels", "/api/v1/operational/inventory/stock-levels"],
  ["finance_invoices", "/api/v1/operational/finance/invoices"],
  ["operational_summary", `/api/v1/operational/reporting/operational-summary?scopeType=business&scopeId=${ctx.businessId}&periodStart=2020-01-01&periodEnd=2035-12-31`],
  ["exceptions_read", "/api/v1/operational/exceptions"],
];

for (const [name, p] of spineGets) {
  const r = await apiReq(jwt, ctx.tenantId, "GET", p);
  const ok = r.status === 200 || r.status === 403;
  log(name, ok, { status: r.status });
}

if (scope) {
  const qs = new URLSearchParams({
    scopeType: scope.scopeType,
    scopeId: scope.scopeId,
    periodStart: "2020-01-01",
    periodEnd: "2035-12-31",
  });
  const reconSubject = ctx.submitterSubject ?? ctx.subject;
  const reconJwt = reconSubject ? mintJwt(reconSubject) : jwt;
  const recon = await apiReq(
    reconJwt,
    ctx.tenantId,
    "GET",
    `/api/v1/operational/reporting/finance-reconciliation?${qs}`,
  );
  log("finance_reconciliation_6_20", recon.status === 200 || recon.status === 403, {
    status: recon.status,
  });
} else {
  log("finance_reconciliation_6_20", false, { note: "missing_business_id" });
}

const assuranceTenant = process.env.HOSTED_ASSURANCE_TENANT?.trim() ?? G_C4_TENANT;
const cross = await apiReq(jwt, assuranceTenant, "GET", "/api/v1/organisation/legal-entities");
const isolationOk = cross.status === 403 || cross.status === 401;
log("tenant_isolation_6_22", isolationOk, { status: cross.status, probeTenant: assuranceTenant });

if (process.env.HOSTED_M6_WRITE_SMOKE === "1" && scope) {
  const writeSubject =
    process.env.M6_WRITE_SUBJECT?.trim() ?? ctx.submitterSubject ?? ctx.subject;
  const writeJwt = writeSubject ? mintJwt(writeSubject) : jwt;
  const reviewerSub =
    process.env.M6_REVIEWER_SUBJECT?.trim() ?? ctx.operatorSubject ?? "";

  const stamp = Date.now();
  const inv = await apiReq(writeJwt, ctx.tenantId, "POST", "/api/v1/business-control/finance/invoices", {
    amount: "10.00",
    currencyCode: "NGN",
    description: `M6 WP6-C invoice ${stamp}`,
    ...scope,
  });
  log("post_invoice", inv.status === 201, { status: inv.status });

  if (inv.status === 201 && inv.data?.id) {
    const pay = await apiReq(writeJwt, ctx.tenantId, "POST", "/api/v1/business-control/finance/payments", {
      amount: "10.00",
      currencyCode: "NGN",
      description: `M6 WP6-C payment ${stamp}`,
      invoiceId: inv.data.id,
      ...scope,
    });
    log("post_payment", pay.status === 201, { status: pay.status });

    const ex = await apiReq(writeJwt, ctx.tenantId, "POST", "/api/v1/operational/reporting/exceptions", {
      sourceModule: "finance",
      sourceKind: "finance_invoice",
      sourceId: inv.data.id,
      description: `M6 WP6-C exception ${stamp}`,
      ...scope,
    });
    const exOk = ex.status === 201 && Boolean(ex.data?.id);
    log("post_exception", exOk, { status: ex.status, code: ex.data?.code });

    if (reviewerSub && exOk) {
      const reviewerJwt = mintJwt(reviewerSub);
      const review = await apiReq(
        reviewerJwt,
        ctx.tenantId,
        "POST",
        `/api/v1/operational/reporting/exceptions/${ex.data.id}/reviews`,
        { finding: `M6 review ${stamp}` },
      );
      const twoActorOk = review.status === 201;
      log("two_actor_exception_review_6_21", twoActorOk, { status: review.status });
    } else {
      console.log(
        "two_actor_exception_review_6_21=SKIPPED set M6_REVIEWER_SUBJECT to a different granted actor",
      );
    }
  }
} else {
  console.log("write_spine=SKIPPED set HOSTED_M6_WRITE_SMOKE=1 for POST chain");
}

const failed = checks.filter((c) => !c.ok);
console.log(
  JSON.stringify(
    {
      event: failed.length ? "m6_wp6c_spine_fail" : "m6_wp6c_spine_ok",
      tenantId: ctx.tenantId,
      businessId: ctx.businessId,
      checks,
    },
    null,
    2,
  ),
);
process.exit(failed.length ? 1 : 0);