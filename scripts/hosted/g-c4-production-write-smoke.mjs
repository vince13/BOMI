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
const debit = await post("/api/v1/business-control/finance/ledger-accounts", {
  ...scope,
  code: `D${String(suffix).slice(-5)}`,
  name: `G-C4 debit ${suffix}`,
  accountType: "asset",
});
const credit = await post("/api/v1/business-control/finance/ledger-accounts", {
  ...scope,
  code: `C${String(suffix).slice(-5)}`,
  name: `G-C4 credit ${suffix}`,
  accountType: "income",
});
const debitId = debit.json?.id;
const creditId = credit.json?.id;
const journal =
  debit.status === 201 && credit.status === 201 && debitId && creditId
    ? await post("/api/v1/business-control/finance/journals", {
        ...scope,
        currencyCode: "USD",
        lines: [
          { accountId: debitId, debit: "10.0000", credit: "0" },
          { accountId: creditId, debit: "0", credit: "10.0000" },
        ],
      })
    : { status: 0, json: { reason: "ledger_accounts_not_created" } };

const ok = supplier.status === 201 && debit.status === 201 && credit.status === 201 && journal.status === 201;
const report = {
  event: ok ? "g_c4_write_smoke_ok" : "g_c4_write_smoke_failed",
  supplier: { status: supplier.status },
  ledgerAccounts: { debit: debit.status, credit: credit.status },
  journal: { status: journal.status },
};
console.log(JSON.stringify(report));
process.exit(report.event.endsWith("_ok") ? 0 : 1);