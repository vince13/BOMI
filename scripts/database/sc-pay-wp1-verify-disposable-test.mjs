#!/usr/bin/env node
/** Disposable tests for SC-PAY WP1 verify + transactional apply helper behaviour (local Docker only). */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";
import {
  SC_PAY_WP1_APPLY_FILES,
  preflightScPayWp1,
  verifyScPayWp1,
} from "./sc-pay-wp1-verify.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-wp1-verify-test";
const port = 54350;
const database = "bomi_sc_pay_wp1_verify";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const WP1_FILES = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
];
const OWNERSHIP_REMEDIATION = "database/migrations/0040_storefront_payment_function_ownership.sql";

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

    const preflightBefore = await preflightScPayWp1(admin);
    record(preflightBefore.ok, "preflight passes before SC-PAY");

    const verifyBefore = await verifyScPayWp1(admin);
    record(!verifyBefore.ok, "verify fails before SC-PAY", verifyBefore.failures[0] ?? "");

    await admin.query("BEGIN");
    try {
      for (const file of SC_PAY_WP1_APPLY_FILES) {
        await admin.query(readFileSync(path.join(root, file), "utf8"));
      }
      const verifyWp1Only = await verifyScPayWp1(admin);
      const ownerOnlyFailures = verifyWp1Only.failures.filter((f) => f.includes("_owner"));
      record(
        !verifyWp1Only.ok && ownerOnlyFailures.length > 0,
        "verify fails WP1-only on owner checks before 0040",
        ownerOnlyFailures[0] ?? "",
      );
      await admin.query(readFileSync(path.join(root, OWNERSHIP_REMEDIATION), "utf8"));
      const verifyMid = await verifyScPayWp1(admin);
      record(verifyMid.ok, "verify passes inside transaction after 0040 before commit");
      if (!verifyMid.ok) throw new Error("mid verify failed");
      await admin.query("COMMIT");
    } catch (error) {
      await admin.query("ROLLBACK");
      throw error;
    }

    const verifyAfter = await verifyScPayWp1(admin);
    record(verifyAfter.ok, "verify passes after commit");
    record(
      verifyAfter.checks.registry_moniepoint_pos_checkout === true,
      "verify enforces moniepoint non-redirect registry",
    );

    await admin.query("BEGIN");
    try {
      await admin.query(
        `CREATE TABLE public.sc_pay_verify_rollback_probe (id int PRIMARY KEY)`,
      );
      await admin.query("ROLLBACK");
    } catch {
      await admin.query("ROLLBACK").catch(() => {});
    }
    const probe = await admin.query(
      `SELECT to_regclass('public.sc_pay_verify_rollback_probe') IS NULL AS absent`,
    );
    record(probe.rows[0].absent === true, "transaction rollback discards ddl probe");
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const failed = results.filter((r) => r[0] === "FAIL");
  console.log(
    JSON.stringify({
      event: "sc_pay_wp1_verify_disposable",
      total: results.length,
      failed: failed.length,
      results,
    }),
  );
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp1_verify_disposable_fail", error: error.message }));
  process.exit(1);
});