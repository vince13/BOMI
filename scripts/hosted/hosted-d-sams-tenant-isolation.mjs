#!/usr/bin/env node
/** WP4: D Sams tenant isolation vs assurance (+ optional pilot). Requires env UUIDs. */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT, G_C4_BUSINESS, G_C4_ADMIN_JWT_SUB } from "../database/g-c4-postflight.mjs";
import { PILOT } from "./hosted-impl-018-pilot-ids.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();

const dsamsTenant = process.env.HOSTED_DSAMS_TENANT?.trim();
const dsamsBusiness = process.env.HOSTED_DSAMS_BUSINESS_ID?.trim();
const dsamsOperatorSub = process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim();

if (!dsamsTenant || !dsamsBusiness) {
  console.error("HOSTED_DSAMS_TENANT and HOSTED_DSAMS_BUSINESS_ID required");
  process.exit(2);
}

for (const [label, id, forbidden] of [
  ["tenant", dsamsTenant, [G_C4_TENANT, PILOT.tenantId]],
  ["business", dsamsBusiness, [G_C4_BUSINESS]],
]) {
  if (forbidden.includes(id)) {
    console.error(`${label} must not equal assurance or pilot UUID`);
    process.exit(2);
  }
}

const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");

async function get(path, subject, tenantId) {
  const res = await fetch(`${base}${path}`, {
    headers: {
      authorization: `Bearer ${mintSupabaseJwt(subject)}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(60_000),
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

const cross = await get("/api/v1/organisation/businesses", G_C4_ADMIN_JWT_SUB, dsamsTenant);
checks.push({
  name: "assurance_user_cannot_use_dsams_tenant_header",
  ok: cross.status === 403 || cross.status === 404,
  status: cross.status,
});

if (dsamsOperatorSub) {
  const own = await get("/api/v1/organisation/businesses", dsamsOperatorSub, dsamsTenant);
  const rows = Array.isArray(own.data) ? own.data : [];
  checks.push({
    name: "dsams_operator_sees_dsams_business",
    ok: own.status === 200 && rows.some((r) => r.id === dsamsBusiness),
    status: own.status,
    count: rows.length,
  });
  checks.push({
    name: "dsams_tenant_excludes_assurance_business",
    ok: !rows.some((r) => r.id === G_C4_BUSINESS),
    status: own.status,
  });
}

const assuranceList = await get("/api/v1/organisation/businesses", G_C4_ADMIN_JWT_SUB, G_C4_TENANT);
const aRows = Array.isArray(assuranceList.data) ? assuranceList.data : [];
checks.push({
  name: "assurance_tenant_excludes_dsams_business",
  ok: assuranceList.status === 200 && !aRows.some((r) => r.id === dsamsBusiness),
  status: assuranceList.status,
});

const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ event: failed.length ? "dsams_isolation_failed" : "dsams_isolation_ok", checks }, null, 2));
process.exit(failed.length ? 1 : 0);