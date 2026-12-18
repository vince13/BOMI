#!/usr/bin/env node
/** Verify 0041 webhook role membership and least-privilege boundary. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { STOREFRONT_COMMERCE_SCHEMA_FILES } from "./storefront-commerce-schema.mjs";
import {
  ensureDisposablePaymentPrincipals,
  webhookPoolUrl,
} from "./sc-pay-disposable-payment-principals.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-wp2-webhook-role";
const port = 54352;
const database = "bomi_sc_pay_wp2_webhook";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;

const WP1 = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
  "database/migrations/0040_storefront_payment_function_ownership.sql",
  "database/migrations/0041_storefront_payment_webhook_role_membership.sql",
  "database/migrations/0042_storefront_payment_intent_storefront_rls.sql",
  "database/migrations/0050_commerce_payment_webhook_ingress_principal.sql",
];

const results = [];
const record = (ok, name, extra = "") => results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });

async function apply(client, files) {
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
    for (const role of ["anon", "authenticated", "service_role", "bomi_app", "bomi_login"]) {
      await admin.query(
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${role}') THEN
           CREATE ROLE ${role} NOLOGIN; END IF; END $$`,
      );
    }
    await apply(admin, STOREFRONT_COMMERCE_SCHEMA_FILES.filter((f) => !WP1.includes(f)));
    await apply(admin, WP1);

    await ensureDisposablePaymentPrincipals(admin, database);

    const member = await admin.query(
      `SELECT pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER') AS ok`,
    );
    record(member.rows[0]?.ok === false, "0050 revokes bomi_payment_webhook from bomi_app");

    const ingressUrl = webhookPoolUrl(url);
    const ingress = new pg.Client({ connectionString: ingressUrl });
    await ingress.connect();
    await ingress.query("BEGIN");
    let assumeOk = false;
    try {
      await ingress.query("SET LOCAL ROLE bomi_payment_webhook");
      const who = await ingress.query("SELECT current_user AS u, session_user AS su");
      assumeOk = who.rows[0]?.u === "bomi_payment_webhook";
    } catch {
      assumeOk = false;
    }
    await ingress.query("ROLLBACK");
    await ingress.end();
    record(assumeOk, "webhook ingress login can SET LOCAL ROLE bomi_payment_webhook");

    const probe = new pg.Client({ connectionString: ingressUrl });
    await probe.connect();
    await probe.query("BEGIN");
    await probe.query("SET LOCAL ROLE bomi_payment_webhook");
    let selectDenied = false;
    try {
      await probe.query(`SELECT 1 FROM commerce_payment_intents LIMIT 1`);
    } catch {
      selectDenied = true;
    }
    await probe.query("ROLLBACK");
    await probe.end();
    record(selectDenied, "webhook role cannot SELECT payment intents");

    const execClient = new pg.Client({ connectionString: ingressUrl });
    await execClient.connect();
    const canExec = await execClient.query(
      `SELECT has_function_privilege(
         'bomi_payment_webhook',
         to_regprocedure('bomi.commerce_apply_payment_provider_event(text, text, text, text, text, bigint, text, text)'),
         'EXECUTE') AS ok`,
    );
    record(canExec.rows[0]?.ok === true, "webhook role can EXECUTE apply function");
    await execClient.end();
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const failed = results.filter((r) => r[0] === "FAIL");
  console.log(JSON.stringify({ event: "sc_pay_wp2_webhook_role_disposable", failed: failed.length, results }));
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(JSON.stringify({ event: "sc_pay_wp2_webhook_role_fail", error: error.message }));
  process.exit(1);
});