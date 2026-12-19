#!/usr/bin/env node
/** Read-only hosted permission reconciliation for pilot operator 3333 vs admin 6666. */
import { execFileSync } from "node:child_process";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();

const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const adminSub = "66666666-6666-4666-8666-666666666666";
const operatorSub = "33333333-3333-4333-8333-333333333333";

function mint(sub) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", sub], { encoding: "utf8" })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);
}

async function get(token, tenantId, path) {
  const res = await fetch(`${api}${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

function commerceCodes(perms) {
  if (!Array.isArray(perms)) return [];
  return perms
    .filter((p) => typeof p?.code === "string" && p.code.startsWith("commerce."))
    .map((p) => ({
      code: p.code,
      scope_type: p.scope_type ?? null,
      scope_id: p.scope_id ?? null,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

function hasAny(codes, list) {
  const set = new Set(codes.map((c) => c.code));
  return list.filter((c) => set.has(c));
}

const storefrontNavAnyOf = [
  "commerce.storefront.write",
  "commerce.catalogue.read",
  "commerce.delivery.write",
  "commerce.order.read",
  "commerce.notification.read",
  "commerce.payment.read",
];

const report = { api, tenantA, tenantB, subjects: { adminSub, operatorSub } };

for (const [label, sub] of [
  ["admin", adminSub],
  ["staging_operator", operatorSub],
]) {
  const token = mint(sub);
  if (!token) throw new Error(`mint failed ${label}`);
  const session = await get(token, tenantA, "/api/v1/auth/session");
  const tenants = await get(token, tenantA, "/api/v1/tenants");
  const perms = await get(token, tenantA, "/api/v1/operational/effective-permissions");
  const storefrontsA = await get(token, tenantA, "/api/v1/commerce/storefronts");
  const storefrontsB = await get(token, tenantB, "/api/v1/commerce/storefronts");
  const manageGrants = await get(token, tenantA, "/api/v1/organisation/permissions?grantable=1");
  const commerce = commerceCodes(perms.body);
  report[label] = {
    session_status: session.status,
    userAccountId: session.body?.userAccountId ?? null,
    tenantId: session.body?.tenantId ?? null,
    tenants_status: tenants.status,
    tenant_ids: Array.isArray(tenants.body)
      ? tenants.body.map((t) => t.tenantId)
      : tenants.body,
    effective_permissions_status: perms.status,
    commerce_permissions: commerce,
    storefront_nav_codes_present: hasAny(commerce, storefrontNavAnyOf),
    access_manage_grants: commerce.some((c) => c.code === "access.manage_grants") ||
      (Array.isArray(perms.body) && perms.body.some((p) => p.code === "access.manage_grants")),
    storefronts_tenant_a: storefrontsA.status,
    storefronts_tenant_b: storefrontsB.status,
    permissions_catalogue_status: manageGrants.status,
  };
}

console.log(JSON.stringify(report, null, 2));