#!/usr/bin/env node
/**
 * Verifies hosted API exposes commerce permissions as grantable in the catalogue probe.
 * Run: pnpm test:hosted-commerce-grant-routing
 */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { execFileSync } from "node:child_process";

loadEnvLocal();

const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const tenant = process.env.HOSTED_COMMERCE_PROBE_TENANT?.trim() ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const subject =
  process.env.HOSTED_COMMERCE_PROBE_SUBJECT?.trim() ?? "66666666-6666-4666-8666-666666666666";

async function main() {
  const probeRes = await fetch(`${apiBase}/health/grant-routing`, {
    signal: AbortSignal.timeout(30_000),
  });
  const probe = await probeRes.json().catch(() => ({}));
  const routingOk =
    probeRes.ok && probe?.checks?.commerce_storefront_write_grantable === true;
  console.log(
    `health_grant_routing=${routingOk ? "PASS" : "FAIL"} status=${probeRes.status} body=${JSON.stringify(probe)}`,
  );

  const mintOut = execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", subject], {
    encoding: "utf8",
  });
  const token = mintOut.split("\n").find((line) => line.startsWith("token="))?.slice(6);
  const catRes = await fetch(`${apiBase}/api/v1/organisation/permissions`, {
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenant,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  });
  const rows = catRes.ok ? await catRes.json() : [];
  const commerce = Array.isArray(rows)
    ? rows.filter((row) => String(row.code).startsWith("commerce."))
    : [];
  const grantable = commerce.filter((row) => row.grantable !== false).length;
  const catalogueOk = catRes.ok && commerce.length > 0 && grantable === commerce.length;
  console.log(
    `permissions_catalogue_commerce=${catalogueOk ? "PASS" : "FAIL"} status=${catRes.status} commerce=${commerce.length} grantable=${grantable}`,
  );

  if (!routingOk || !catalogueOk) process.exit(1);
}

void main();