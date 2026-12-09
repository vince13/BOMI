#!/usr/bin/env node
/** GET industry operational list routes on production (F&B, hospitality, construction reads). */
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

const api = (process.env.BOMI_API_URL ?? env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(
  /\/$/,
  "",
);
const tenant = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = process.env.HOSTED_ASSURANCE_BUSINESS ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

const jwt =
  process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim() ??
  (() => {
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
    return mintOut.split("\n").find((l) => l.startsWith("token="))?.slice(6);
  })();

if (!jwt) {
  console.error("JWT required");
  process.exit(2);
}

const paths = [
  "fb/products",
  "hosp/rooms",
  "hosp/reservations",
  "cons/projects",
  "cons/activities",
];

let failed = 0;
for (const segment of paths) {
  const url = `${api}/api/v1/operational/${segment}?scopeType=business&scopeId=${business}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${jwt}`, "x-tenant-id": tenant },
  });
  const ok = res.status === 200;
  if (!ok) failed += 1;
  console.log(JSON.stringify({ segment, status: res.status, ok }));
}
process.exit(failed ? 1 : 0);