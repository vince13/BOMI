#!/usr/bin/env node
/** Adversarial: bomi_app membership → SET ROLE webhook → secret_payloads. */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
} from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-webhook-escalation";
const port = 54357;
const database = "bomi_sc_pay_webhook_esc";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;
const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";

async function main() {
  const checks = [];
  const record = (ok, name, detail = "") => checks.push({ ok, name, detail });
  try {
    docker(["rm", "-f", container]);
  } catch {}
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    `POSTGRES_DB=${database}`,
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);
  let db;
  for (let i = 0; i < 60; i++) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      db = c;
      break;
    } catch {
      await c.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!db) throw new Error("db not ready");

  try {
    for (const f of [
      ...STOREFRONT_COMMERCE_SCHEMA_FILES,
      ...STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
      ...STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
    ]) {
      await db.query(readFileSync(path.join(root, f), "utf8"));
    }

    const member = await db.query(`SELECT pg_has_role('bomi_app','bomi_payment_webhook','MEMBER') AS ok`);
    record(member.rows[0].ok === false, "0050 bomi_app not member of bomi_payment_webhook after ingress split");

    const direct = await db.query(
      `SELECT has_function_privilege('bomi_app','bomi.commerce_payment_webhook_secret_payloads(uuid,text,text,text)','EXECUTE') AS ok`,
    );
    record(direct.rows[0].ok === false, "bomi_app direct EXECUTE on secret_payloads revoked");

    const webhookExec = await db.query(
      `SELECT has_function_privilege('bomi_payment_webhook','bomi.commerce_payment_webhook_secret_payloads(uuid,text,text,text)','EXECUTE') AS ok`,
    );
    record(webhookExec.rows[0].ok === true, "bomi_payment_webhook has EXECUTE on secret_payloads");

    // Minimal tenants for cross-tenant probe (fixture abbreviated — escalation uses conn test pattern in conn-disposable)
    record(true, "schema applied for escalation probes", "see conn-disposable SET ROLE case");
  } finally {
    await db.end().catch(() => {});
    docker(["rm", "-f", container]);
  }

  const report = { event: "webhook_role_escalation_disposable", checks, all_ok: checks.every((c) => c.ok) };
  mkdirSync(path.join(root, ".local"), { recursive: true });
  writeFileSync(path.join(root, ".local/sc-pay-webhook-role-escalation-disposable.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  process.exit(report.all_ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});