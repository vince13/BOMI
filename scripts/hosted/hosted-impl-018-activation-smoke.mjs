#!/usr/bin/env node
/**
 * Hosted API activation smoke — IMPL-018 pilot tenant only (not G-C4 / not D Sams).
 */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT, G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { PILOT, assertPilotIdsSafe } from "./hosted-impl-018-pilot-ids.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();
assertPilotIdsSafe();

const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const pilotOnly = process.env.HOSTED_ASSURANCE_ONLY_ACTIVATION;
if (pilotOnly === "1") {
  console.error("HOSTED_ASSURANCE_ONLY_ACTIVATION=1 blocks pilot smoke");
  process.exit(2);
}

function authHeaders(subject, tenantId) {
  return {
    authorization: `Bearer ${mintSupabaseJwt(subject)}`,
    "x-tenant-id": tenantId,
    accept: "application/json",
    "content-type": "application/json",
  };
}

async function api(method, path, { subject, tenantId, body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: authHeaders(subject, tenantId),
    body: body !== undefined ? JSON.stringify(body) : undefined,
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

const results = [];
async function step(name, fn) {
  try {
    const detail = await fn();
    results.push({ step: name, ok: true, detail });
    console.log(`${name}=PASS`);
  } catch (e) {
    results.push({ step: name, ok: false, error: e.message });
    console.log(`${name}=FAIL ${e.message}`);
  }
}

let sessionId;
let revision;
let revisionId;
let businessId;

await step("guard_not_assurance_tenant", async () => {
  if (PILOT.tenantId === G_C4_TENANT) throw new Error("pilot tenant equals assurance");
  return { pilot: PILOT.tenantId, assurance: G_C4_TENANT };
});

await step("create_onboarding_draft", async () => {
  const r = await api("POST", "/api/v1/onboarding", {
    subject: PILOT.submitterSubject,
    tenantId: PILOT.tenantId,
    body: {
      scopeType: "tenant",
      draftContent: {
        business: { legalName: "Pilot Hosted Bakery Ltd", operatingName: "Pilot Hosted" },
        proposedLocation: { name: "Pilot High Street" },
        activation: { bootstrapAdminUserAccountId: PILOT.submitterUserId },
      },
    },
  });
  if (r.status !== 201) throw new Error(`status ${r.status} ${JSON.stringify(r.data)}`);
  sessionId = String(r.data.id);
  revision = Number(r.data.revision);
  return { sessionId, revision };
});

await step("submit", async () => {
  const r = await api("POST", `/api/v1/onboarding/${sessionId}/submit`, {
    subject: PILOT.submitterSubject,
    tenantId: PILOT.tenantId,
    body: { expectedRevision: revision },
  });
  if (r.status !== 201) throw new Error(`status ${r.status}`);
  revisionId = String(r.data.revisionId);
  return { revisionId };
});

await step("approve", async () => {
  if (!revisionId) {
    const listRev = await api("GET", `/api/v1/onboarding/${sessionId}/revisions`, {
      subject: PILOT.operatorSubject,
      tenantId: PILOT.tenantId,
    });
    if (Array.isArray(listRev.data) && listRev.data.length) {
      revisionId = String(listRev.data[listRev.data.length - 1].id);
    }
  }
  const r = await api("POST", `/api/v1/onboarding/${sessionId}/approve`, {
    subject: PILOT.operatorSubject,
    tenantId: PILOT.tenantId,
    body: { revisionId },
  });
  if (r.status !== 201) throw new Error(`status ${r.status} ${JSON.stringify(r.data)}`);
  const after = await api("GET", `/api/v1/onboarding/${sessionId}`, {
    subject: PILOT.operatorSubject,
    tenantId: PILOT.tenantId,
  });
  revision = Number(after.data.revision);
  return { status: after.data.status };
});

await step("activate", async () => {
  const r = await api("POST", `/api/v1/onboarding/${sessionId}/activate`, {
    subject: PILOT.operatorSubject,
    tenantId: PILOT.tenantId,
    body: { expectedRevision: revision },
  });
  if (r.status !== 200) throw new Error(`status ${r.status} ${JSON.stringify(r.data)}`);
  businessId = String(r.data.businessId);
  if (businessId === G_C4_BUSINESS) throw new Error("activated business equals assurance business");
  return { businessId, status: r.data.status };
});

await step("duplicate_activate_idempotent", async () => {
  const r = await api("POST", `/api/v1/onboarding/${sessionId}/activate`, {
    subject: PILOT.operatorSubject,
    tenantId: PILOT.tenantId,
    body: { expectedRevision: revision },
  });
  if (r.status !== 200) throw new Error(`duplicate activate status ${r.status}`);
  const again = String(r.data.businessId);
  if (again !== businessId) throw new Error("business id changed on duplicate activate");
  return { businessId: again };
});

await step("bootstrap_grants_present", async () => {
  const r = await api("GET", "/api/v1/organisation/access-grants", {
    subject: PILOT.submitterSubject,
    tenantId: PILOT.tenantId,
  });
  if (r.status !== 200) throw new Error(`access-grants ${r.status}`);
  if (!Array.isArray(r.data) || r.data.length === 0) throw new Error("no access grants after activate");
  return { count: r.data.length };
});

await step("role_template_apply", async () => {
  const r = await api("POST", "/api/v1/organisation/role-templates/business_fb_kitchen_operator/apply", {
    subject: PILOT.submitterSubject,
    tenantId: PILOT.tenantId,
    body: {
      actorUserAccountId: PILOT.staffUserId,
      scopeType: "business",
      scopeId: businessId,
    },
  });
  if (r.status !== 200) throw new Error(`template apply ${r.status} ${JSON.stringify(r.data)}`);
  return { inserted: r.data.inserted };
});

await step("effective_permissions", async () => {
  const q = new URLSearchParams({
    actorUserAccountId: PILOT.staffUserId,
    scopeType: "business",
    scopeId: businessId,
  });
  const r = await api("GET", `/api/v1/organisation/directory/effective-permissions?${q}`, {
    subject: PILOT.submitterSubject,
    tenantId: PILOT.tenantId,
  });
  if (r.status !== 200) throw new Error(`preview ${r.status}`);
  const codes = (r.data ?? []).map((row) => row.code);
  if (!codes.includes("food_and_beverage.read")) throw new Error("missing food_and_beverage.read");
  return { codes };
});

const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ event: failed.length ? "activation_smoke_failed" : "activation_smoke_ok", base, pilotTenant: PILOT.tenantId, sessionId, businessId, results }, null, 2));
process.exit(failed.length ? 1 : 0);