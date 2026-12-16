#!/usr/bin/env node
/** Disposable: 0040 ownership remediation + verifier owner checks. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";
import { verifyScPayWp1 } from "./sc-pay-wp1-verify.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-wp1-ownership-test";
const port = 54351;
const database = "bomi_sc_pay_wp1_owner";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const WP1_FILES = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
];

const MIGRATION_0040 = "database/migrations/0040_storefront_payment_function_ownership.sql";

const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

async function applyFiles(client, files) {
  for (const file of files) {
    await client.query(readFileSync(path.join(root, file), "utf8"));
  }
}

async function main() {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-p",
    `127.0.0.1:${port}:5432`,
    "-e",
    `POSTGRES_DB=${database}`,
    "postgres:16-alpine",
  ]);

  let admin;
  for (let i = 0; i < 60; i += 1) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      admin = c;
      break;
    } catch {
      await c.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database not ready");

  try {
    for (const role of ["anon", "authenticated", "service_role", "bomi_app"]) {
      await admin.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${role}') THEN
           CREATE ROLE ${role} NOLOGIN; END IF; END $$`,
      );
    }

    const baseFiles = STOREFRONT_COMMERCE_SCHEMA_FILES.filter((f) => !WP1_FILES.includes(f));
    await applyFiles(admin, baseFiles);
    await applyFiles(admin, WP1_FILES);

    const before = await verifyScPayWp1(admin);
    const ownerFailures = before.failures.filter((f) => f.includes("_owner"));
    record(!before.ok && ownerFailures.length > 0, "verify fails owner checks before 0040", ownerFailures[0] ?? "");

    await admin.query("BEGIN");
    await admin.query(readFileSync(path.join(root, MIGRATION_0040), "utf8"));
    const mid = await verifyScPayWp1(admin);
    record(mid.ok, "verify passes inside 0040 transaction");
    if (!mid.ok) throw new Error(mid.failures.join("; "));
    await admin.query("COMMIT");

    const after = await verifyScPayWp1(admin);
    record(after.ok, "verify passes after 0040 commit");

    const owners = await admin.query(
      `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner
         FROM pg_proc p
        WHERE p.oid IN (
          to_regprocedure('bomi.commerce_list_checkout_payment_providers(uuid, text, text, text)'),
          to_regprocedure('bomi.commerce_payment_checkout_provider_eligible(uuid, uuid, text, text, text, text)'),
          to_regprocedure('bomi.commerce_payment_registry_capability_includes(jsonb, text, text)'),
          to_regprocedure('bomi.commerce_payment_provider_is_active(text)')
        )
        ORDER BY 1`,
    );
    const allOwner = owners.rows.every((row) => row.owner === "bomi_payment_owner");
    record(allOwner, "0040 sets bomi_payment_owner on all four helpers", owners.rows.map((r) => r.proname).join(","));
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const failed = results.filter((r) => r[0] === "FAIL");
  console.log(
    JSON.stringify({ event: "sc_pay_wp1_ownership_disposable", total: results.length, failed: failed.length, results }),
  );
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp1_ownership_disposable_fail", error: error.message }));
  process.exit(1);
});