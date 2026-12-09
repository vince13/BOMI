#!/usr/bin/env node
/** Live write smoke after G-C4 postflight (admin JWT). No secrets logged. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (v) env[t.slice(0, i)] = v;
}

const api = process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com";
const tenant = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = process.env.HOSTED_ASSURANCE_BUSINESS ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const mintOut = execFileSync(
  "node",
  ["scripts/hosted/mint-operator-hs256-jwt.mjs", "66666666-6666-4666-8666-666666666666"],
  {
    env: {
      ...process.env,
      SUPABASE_JWT_SECRET: env.SUPABASE_JWT_SECRET,
      SUPABASE_JWT_ISSUER: env.SUPABASE_JWT_ISSUER,
      SUPABASE_JWT_AUDIENCE: env.SUPABASE_JWT_AUDIENCE,
    },
    encoding: "utf8",
    cwd: root,
  },
);
const jwt = mintOut.split("\n").find((l) => l.startsWith("token="))?.slice(6);
if (!jwt) {
  console.error(JSON.stringify({ event: "g_c4_write_smoke_failed", reason: "jwt_mint_failed" }));
  process.exit(2);
}

const headers = {
  authorization: `Bearer ${jwt}`,
  "content-type": "application/json",
  "x-tenant-id": tenant,
};

async function post(pathname, body) {
  const res = await fetch(`${api}${pathname}`, { method: "POST", headers, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json };
}

const scope = { scopeType: "business", scopeId: business };
const suffix = Date.now();
const supplier = await post("/api/v1/business-control/procurement/suppliers", {
  ...scope,
  name: `G-C4 Smoke Supplier ${suffix}`,
});
const ledger = await post("/api/v1/business-control/finance/ledger-accounts", {
  ...scope,
  code: `GC4${String(suffix).slice(-6)}`,
  name: `G-C4 cash ${suffix}`,
  accountType: "asset",
  currencyCode: "USD",
});

const report = {
  event: supplier.status === 201 && ledger.status === 201 ? "g_c4_write_smoke_ok" : "g_c4_write_smoke_failed",
  supplier: { status: supplier.status },
  ledgerAccount: { status: ledger.status },
};
console.log(JSON.stringify(report));
process.exit(report.event.endsWith("_ok") ? 0 : 1);