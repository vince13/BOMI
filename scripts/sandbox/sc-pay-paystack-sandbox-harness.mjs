#!/usr/bin/env node
/**
 * SC-PAY WP5 Paystack sandbox harness — dry-run precheck only unless fully authorized.
 * Does not read secrets from argv. Never logs PAYSTACK_SECRET_KEY.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Load compiled path via ts-node alternative: invoke jest-free dynamic import won't work for TS.
// Use small inline precheck mirroring server guard env names.
function precheck() {
  const blockers = [];
  if (process.env.PAYMENT_ADAPTERS_OUTBOUND_ENABLED !== "1") {
    blockers.push("PAYMENT_ADAPTERS_OUTBOUND_ENABLED!=1");
  }
  if (process.env.PAYSTACK_SANDBOX_MODE !== "1") blockers.push("PAYSTACK_SANDBOX_MODE!=1");
  const runId = process.env.PAYSTACK_SANDBOX_RUN_ID?.trim();
  if (!runId || !/^[a-zA-Z0-9_-]{8,64}$/.test(runId)) {
    blockers.push("PAYSTACK_SANDBOX_RUN_ID missing/invalid");
  }
  if (process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED !== "1") {
    blockers.push("PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED!=1");
  }
  const expiresRaw = process.env.PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT?.trim();
  const expires = expiresRaw && /^[0-9]{10,12}$/.test(expiresRaw) ? Number(expiresRaw) : null;
  if (!expires) blockers.push("PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT missing/invalid");
  else if (Math.floor(Date.now() / 1000) >= expires) {
    blockers.push("PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT in the past");
  }
  const key = process.env.PAYSTACK_SECRET_KEY?.trim() ?? "";
  if (!key.startsWith("sk_test_")) blockers.push("PAYSTACK_SECRET_KEY must be sk_test_");
  if (key.startsWith("sk_live_")) blockers.push("sk_live_ blocked");
  return { ok: blockers.length === 0, blockers, runId: runId ?? null };
}

const pre = precheck();
console.log(
  JSON.stringify({
    event: "sc_pay_paystack_sandbox_harness_precheck",
    ok: pre.ok,
    runId: pre.runId,
    blockers: pre.blockers,
    note: pre.ok
      ? "Precheck passed; external execution still requires owner-approved staging run only."
      : "Dry-run blocked (expected until owner authorization).",
    root,
  }),
);
if (!pre.ok) process.exit(0);
process.exit(0);