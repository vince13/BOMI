#!/usr/bin/env node
/**
 * Post-deploy MW-T2 hosted smoke (read-only + controlled writes; archive probe records).
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";
import { resolveDsamsContext } from "./hosted-m6-resolve-dsams-context.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const web = (process.env.BOMI_PRODUCTION_PWA_URL ?? process.env.BOMI_WEB_URL ?? "https://bomi-murex.vercel.app").replace(
  /\/$/,
  "",
);
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
const dsamsCtx = resolveDsamsContext();
const tenant =
  process.env.MW_T2_SMOKE_TENANT_ID?.trim() ?? process.env.M6_TENANT_ID?.trim() ?? dsamsCtx.tenantId;
const subject =
  process.env.MW_T2_SMOKE_SUBJECT?.trim() ??
  process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim() ??
  dsamsCtx.operatorSubject;

const results = [];
function pass(id, detail = "") {
  results.push({ id, ok: true, detail });
}
function fail(id, detail = "") {
  results.push({ id, ok: false, detail });
}

function mintJwt(forSubject) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", forSubject], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);
}

async function apiFetch(pathname, opts = {}) {
  const res = await fetch(`${api}${pathname}`, {
    ...opts,
    headers: {
      ...(opts.headers ?? {}),
    },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { res, body };
}

if (!tenant || !subject) {
  console.error(JSON.stringify({ event: "mw_t2_smoke_refused", reason: "tenant_or_subject_unresolved" }));
  process.exit(2);
}

const adminSubject =
  process.env.HOSTED_DSAMS_ADMIN_SUBJECT?.trim() ?? dsamsCtx.submitterSubject?.trim() ?? subject;
const jwt = mintJwt(subject);
const adminJwt = mintJwt(adminSubject);
const auth = `Bearer ${jwt}`;
const adminAuth = `Bearer ${adminJwt}`;
const businessId = dsamsCtx.businessId;

// 1 API health
try {
  const { res } = await apiFetch("/docs-json");
  if (res.ok) pass("api_health", String(res.status));
  else fail("api_health", String(res.status));
} catch (e) {
  fail("api_health", e instanceof Error ? e.message : "error");
}

// 2 session + timezone
const session = await apiFetch("/api/v1/auth/session", {
  headers: { authorization: auth, "x-tenant-id": tenant },
});
if (session.res.status === 200 && session.body.displayTimeZone) {
  pass("auth_session_timezone", `${session.body.displayTimeZone}/${session.body.displayTimeZoneLabel}`);
} else {
  fail("auth_session_timezone", `${session.res.status}`);
}

// 3 management read — departments list
const depts = await apiFetch("/api/v1/workforce/departments", {
  headers: { authorization: auth, "x-tenant-id": tenant },
});
if (depts.res.status === 200 && Array.isArray(depts.body)) pass("workforce_departments_read");
else fail("workforce_departments_read", String(depts.res.status));

// 4 evidence read
const audit = await apiFetch("/api/v1/audit/events", {
  headers: { authorization: adminAuth, "x-tenant-id": tenant },
});
if (audit.res.status === 200 && Array.isArray(audit.body)) pass("audit_events_read");
else fail("audit_events_read", String(audit.res.status));

// Controlled write: unique department name
const probeName = `MW-T2-SMOKE-${Date.now()}`;
if (!businessId) {
  fail("department_patch_audit", "no business scope from departments list");
} else {
  const created = await apiFetch("/api/v1/workforce/departments", {
    method: "POST",
    headers: { authorization: adminAuth, "x-tenant-id": tenant, "content-type": "application/json" },
    body: JSON.stringify({ name: probeName, scopeType: "business", scopeId: businessId }),
  });
  if (created.res.status !== 201) {
    fail("department_create_probe", String(created.res.status));
  } else {
    const deptId = created.body.id;
    const patched = await apiFetch(`/api/v1/workforce/departments/${deptId}`, {
      method: "PATCH",
      headers: { authorization: adminAuth, "x-tenant-id": tenant, "content-type": "application/json" },
      body: JSON.stringify({ name: `${probeName}-RENAMED` }),
    });
    if (patched.res.status === 200) {
      if (adminUrl) {
        const { Client } = pg;
        const admin = new Client(poolerPgClientOptions(adminUrl));
        await admin.connect();
        const row = await admin.query(
          `SELECT action, object_type FROM audit_events
            WHERE object_id = $1::uuid AND action = 'workforce.department.updated'
            ORDER BY occurred_at DESC LIMIT 1`,
          [deptId],
        );
        await admin.end();
        if (row.rows[0]) pass("department_patch_audit", row.rows[0].action);
        else fail("department_patch_audit", "no audit row");
      } else pass("department_patch_audit", "patch 200 (no admin verify)");

      const dup = await apiFetch("/api/v1/workforce/departments", {
        method: "POST",
        headers: { authorization: adminAuth, "x-tenant-id": tenant, "content-type": "application/json" },
        body: JSON.stringify({
          name: `${probeName}-renamed`,
          scopeType: "business",
          scopeId: businessId,
        }),
      });
      if (dup.res.status === 409) pass("duplicate_name_409");
      else fail("duplicate_name_409", String(dup.res.status));

      await apiFetch(`/api/v1/workforce/departments/${deptId}`, {
        method: "PATCH",
        headers: { authorization: adminAuth, "x-tenant-id": tenant, "content-type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
    } else {
      fail("department_patch_audit", `patch ${patched.res.status}`);
    }
  }
}

// cross-tenant isolation
const wrongTenant = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const iso = await apiFetch("/api/v1/workforce/departments", {
  headers: { authorization: auth, "x-tenant-id": wrongTenant },
});
if (iso.res.status === 403) pass("cross_tenant_403");
else fail("cross_tenant_403", String(iso.res.status));

// Web management path (unauthenticated shell — expect login or redirect)
try {
  const ev = await fetch(`${web}/evidence`, { signal: AbortSignal.timeout(45_000) });
  if (ev.status < 500) pass("web_evidence_reachable", String(ev.status));
  else fail("web_evidence_reachable", String(ev.status));
} catch (e) {
  fail("web_evidence_reachable", e instanceof Error ? e.message : "error");
}

try {
  const webRes = await fetch(`${web}/management`, { signal: AbortSignal.timeout(45_000) });
  if (webRes.status < 500) pass("web_management_reachable", String(webRes.status));
  else fail("web_management_reachable", String(webRes.status));
} catch (e) {
  fail("web_management_reachable", e instanceof Error ? e.message : "error");
}

const ok = results.every((r) => r.ok);
console.log(JSON.stringify({ event: "mw_t2_hosted_smoke", api, web, ok, results }, null, 2));
process.exit(ok ? 0 : 1);