#!/usr/bin/env node
/** Onboard → submit → approve → activate for D Sams tenant (from provision state). */
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");

if (!existsSync(statePath)) {
  console.error(JSON.stringify({ event: "deferred", dependency: "O-03", need: "run hosted-d-sams-tenant-bootstrap.mjs first" }));
  process.exit(3);
}

const state = JSON.parse(readFileSync(statePath, "utf8"));
const configPath = process.env.HOSTED_DSAMS_CONFIG?.trim() ?? path.join(root, "docs/pilot/d-sams-production.local.json");
let draftNames = { legalName: state.legalName, operatingName: state.legalName };
let locationName = process.env.HOSTED_DSAMS_PRIMARY_LOCATION_NAME?.trim();
if (existsSync(configPath)) {
  try {
    const c = JSON.parse(readFileSync(configPath, "utf8"));
    if (c.onboardingDraft?.business?.legalName) draftNames.legalName = c.onboardingDraft.business.legalName;
    if (c.onboardingDraft?.business?.operatingName) draftNames.operatingName = c.onboardingDraft.business.operatingName;
    if (c.onboardingDraft?.proposedLocation?.name) locationName = c.onboardingDraft.proposedLocation.name;
  } catch {
    /* use state */
  }
}
if (!locationName) {
  console.error(JSON.stringify({ event: "deferred", dependency: "O-02", need: "HOSTED_DSAMS_PRIMARY_LOCATION_NAME or onboardingDraft.proposedLocation.name in production JSON" }));
  process.exit(3);
}

const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");

async function api(method, p, { subject, tenantId, body } = {}) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${mintSupabaseJwt(subject)}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

let sessionId;
let revision;
let revisionId;
let businessId;

const created = await api("POST", "/api/v1/onboarding", {
  subject: state.submitterSubject,
  tenantId: state.tenantId,
  body: {
    scopeType: "tenant",
    draftContent: {
      business: { legalName: draftNames.legalName, operatingName: draftNames.operatingName },
      proposedLocation: { name: locationName },
      activation: { bootstrapAdminUserAccountId: state.adminUserAccountId },
    },
  },
});
if (created.status !== 201) {
  console.error(JSON.stringify({ event: "activation_failed", step: "create", status: created.status, data: created.data }));
  process.exit(1);
}
sessionId = created.data.id;
revision = Number(created.data.revision);

const submitted = await api("POST", `/api/v1/onboarding/${sessionId}/submit`, {
  subject: state.submitterSubject,
  tenantId: state.tenantId,
  body: { expectedRevision: revision },
});
if (submitted.status !== 201) process.exit(1);
revisionId = String(submitted.data.revisionId);

const approved = await api("POST", `/api/v1/onboarding/${sessionId}/approve`, {
  subject: state.operatorSubject,
  tenantId: state.tenantId,
  body: { revisionId },
});
if (approved.status !== 201) process.exit(1);

const sess = await api("GET", `/api/v1/onboarding/${sessionId}`, {
  subject: state.operatorSubject,
  tenantId: state.tenantId,
});
revision = Number(sess.data.revision);

const activated = await api("POST", `/api/v1/onboarding/${sessionId}/activate`, {
  subject: state.operatorSubject,
  tenantId: state.tenantId,
  body: { expectedRevision: revision },
});
if (activated.status !== 200) process.exit(1);
businessId = String(activated.data.businessId);
if (businessId === G_C4_BUSINESS) {
  console.error("business id equals assurance");
  process.exit(2);
}

state.sessionId = sessionId;
state.businessId = businessId;
state.activatedAt = new Date().toISOString();
writeFileSync(statePath, JSON.stringify(state, null, 2));

console.log(JSON.stringify({ event: "dsams_activation_ok", tenantId: state.tenantId, businessId, sessionId }));