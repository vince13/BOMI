#!/usr/bin/env node
/** M6.20 — Finance reconciliation read smoke (admin actor, D Sams business scope). */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { apiReq, dsamsHttpContext, mintJwt } from "./hosted-m6-http.mjs";

loadEnvLocal();
const ctx = dsamsHttpContext();
const subject = ctx.submitterSubject ?? ctx.subject;
const jwt = mintJwt(subject);
const qs = new URLSearchParams({
  scopeType: "business",
  scopeId: ctx.businessId,
  periodStart: "2020-01-01",
  periodEnd: "2035-12-31",
});

const r = await apiReq(
  jwt,
  ctx.tenantId,
  "GET",
  `/api/v1/operational/reporting/finance-reconciliation?${qs}`,
);
const ok = r.status === 200 && r.data && Array.isArray(r.data.invoices);
console.log(
  JSON.stringify(
    {
      event: ok ? "m6_reconciliation_smoke_ok" : "m6_reconciliation_smoke_partial",
      status: r.status,
      code: r.data?.code,
      invoice_rows: ok ? r.data.invoices.length : undefined,
      step_6_20: ok ? "API_READ_PASS" : "CHECK_reporting.read_grant_or_PWA_MR",
    },
    null,
    2,
  ),
);
process.exit(ok || r.status === 403 ? 0 : 1);