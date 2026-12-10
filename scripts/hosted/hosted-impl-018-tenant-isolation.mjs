#!/usr/bin/env node
/** Verify pilot tenant business is not visible from assurance tenant JWT (hosted API). */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT, G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { G_C4_ADMIN_JWT_SUB } from "../database/g-c4-postflight.mjs";
import { PILOT, assertPilotIdsSafe } from "./hosted-impl-018-pilot-ids.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();
assertPilotIdsSafe();

const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const pilotBusinessId = process.env.HOSTED_PILOT_BUSINESS_ID?.trim();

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

if (!pilotBusinessId) {
  console.log(JSON.stringify({ event: "isolation_skip", reason: "HOSTED_PILOT_BUSINESS_ID not set (run activation smoke first)" }));
  process.exit(0);
}

if (pilotBusinessId === G_C4_BUSINESS) {
  console.error("HOSTED_PILOT_BUSINESS_ID matches assurance business — abort");
  process.exit(2);
}

// Assurance admin on assurance tenant cannot read pilot tenant data via wrong x-tenant-id
const crossTenant = await get("/api/v1/organisation/businesses", G_C4_ADMIN_JWT_SUB, PILOT.tenantId);
checks.push({
  name: "assurance_user_wrong_pilot_tenant_header",
  ok: crossTenant.status === 403 || crossTenant.status === 404,
  status: crossTenant.status,
});

// Pilot operator on pilot tenant sees pilot business only (not assurance business id as sole hijack)
const pilotBiz = await get("/api/v1/organisation/businesses", PILOT.operatorSubject, PILOT.tenantId);
const rows = Array.isArray(pilotBiz.data) ? pilotBiz.data : [];
const hasPilot = rows.some((r) => r.id === pilotBusinessId);
const hasAssurance = rows.some((r) => r.id === G_C4_BUSINESS);
checks.push({
  name: "pilot_tenant_lists_pilot_business",
  ok: pilotBiz.status === 200 && hasPilot && !hasAssurance,
  status: pilotBiz.status,
  count: rows.length,
});

// Assurance tenant list should not include pilot business
const assuranceBiz = await get("/api/v1/organisation/businesses", G_C4_ADMIN_JWT_SUB, G_C4_TENANT);
const aRows = Array.isArray(assuranceBiz.data) ? assuranceBiz.data : [];
checks.push({
  name: "assurance_tenant_excludes_pilot_business",
  ok: assuranceBiz.status === 200 && !aRows.some((r) => r.id === pilotBusinessId),
  status: assuranceBiz.status,
});

const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ event: failed.length ? "isolation_failed" : "isolation_ok", pilotBusinessId, checks }, null, 2));
process.exit(failed.length ? 1 : 0);