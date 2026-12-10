#!/usr/bin/env node
/**
 * Milestone 2 WP3 preflight — no mutations.
 * Confirms config path, tenant/business UUID safety, and engineering prerequisites.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { G_C4_TENANT, G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { PILOT } from "./hosted-impl-018-pilot-ids.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadEnvLocal();
const configPath =
  process.env.HOSTED_DSAMS_CONFIG?.trim() ??
  path.join(root, "docs/pilot/d-sams-production.local.json");

const FORBIDDEN_TENANTS = new Set([G_C4_TENANT, PILOT.tenantId]);
const FORBIDDEN_BUSINESS = new Set([G_C4_BUSINESS]);
const PLACEHOLDER = /^REPLACE_|00000000-0000-4000-8000-/;

const lenient = process.argv.includes("--lenient") || process.env.DSAMS_PREFLIGHT_LENIENT === "1";
const report = { event: "gate_b_preflight", ok: true, lenient, checks: [] };

function check(name, ok, detail) {
  report.checks.push({ name, ok, detail });
  if (!ok) report.ok = false;
}

if (!existsSync(configPath)) {
  check("config_file_exists", false, { path: configPath, hint: "copy d-sams-production-configuration.template.json" });
} else {
  check("config_file_exists", true, { path: configPath });
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (e) {
    check("config_json_parse", false, { error: String(e) });
  }
  if (config) {
    const tid = config.tenantId;
    const bid = config.scope?.scopeId;
    const bootstrapExecute =
      process.env.HOSTED_DSAMS_TENANT_PROVISION_APPROVED === "1" &&
      (PLACEHOLDER.test(String(tid ?? "")) || PLACEHOLDER.test(String(bid ?? "")));
    if (bootstrapExecute) {
      for (const name of [
        "tenant_id_present",
        "business_scope_present",
        "tenant_not_assurance_or_pilot",
        "business_not_assurance",
      ]) {
        report.checks.push({ name, ok: true, detail: { pending_wp3_bootstrap: true, tenantId: tid, scopeId: bid } });
      }
    } else {
      check("tenant_id_present", Boolean(tid) && !PLACEHOLDER.test(String(tid)), { tenantId: tid ?? null });
      check("tenant_not_assurance_or_pilot", !FORBIDDEN_TENANTS.has(tid), { tenantId: tid });
      check("business_scope_present", Boolean(bid) && !PLACEHOLDER.test(String(bid)), { scopeId: bid ?? null });
      check("business_not_assurance", !FORBIDDEN_BUSINESS.has(bid), { scopeId: bid });
    }
    const gateBok = process.env.GATE_B_VALIDATED === "1";
    if (!lenient) {
      check("gate_b_owner_flag", gateBok, {
        required: "GATE_B_VALIDATED=1 after workbook validation per Gate B protocol",
        current: process.env.GATE_B_VALIDATED ?? "(unset)",
      });
    } else {
      report.checks.push({
        name: "gate_b_owner_flag",
        ok: gateBok,
        detail: { skipped_strict: true, current: process.env.GATE_B_VALIDATED ?? "(unset)" },
      });
    }
    const sections = ["inventoryLocations", "inventoryItems", "fbProducts", "fbMenus", "recipes"];
    const empty = sections.filter((k) => !Array.isArray(config[k]) || config[k].length === 0);
    const dataOk = empty.length === 0;
    if (!lenient) {
      check("master_data_populated", dataOk, {
        emptySections: empty,
        note: "Populate from validated Gate B before WP3 apply",
      });
    } else {
      report.checks.push({
        name: "master_data_populated",
        ok: dataOk,
        detail: { skipped_strict: true, emptySections: empty },
      });
    }
  }
}

const readiness = spawnSync(process.execPath, ["scripts/pilot/d-sams-readiness-check.mjs"], {
  cwd: root,
  encoding: "utf8",
  env: process.env,
});
const readinessOk = readiness.status === 0;
check("engineering_readiness_script", readinessOk, {
  exit: readiness.status,
  event: readinessOk
    ? undefined
    : (() => {
        try {
          return JSON.parse(readiness.stdout ?? "{}").event;
        } catch {
          return readiness.stderr?.slice(0, 200) ?? "unknown";
        }
      })(),
});

if (lenient && !report.ok) {
  report.event = "gate_b_preflight_gaps";
  report.ok_for_execute = false;
}
console.log(JSON.stringify(report, null, 2));
process.exit(lenient ? 0 : report.ok ? 0 : 1);