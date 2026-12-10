#!/usr/bin/env node
/** Read-only: list deferred Milestone 2 owner dependencies and env readiness. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const configPath = process.env.HOSTED_DSAMS_CONFIG?.trim() ?? path.join(root, "docs/pilot/d-sams-production.local.json");

const items = [
  { id: "O-01", label: "Gate B workbook VALIDATED", ok: process.env.GATE_B_VALIDATED === "1" },
  { id: "O-02", label: "Legal name (HOSTED_DSAMS_LEGAL_NAME)", ok: Boolean(process.env.HOSTED_DSAMS_LEGAL_NAME?.trim()) },
  { id: "O-03", label: "Tenant UUID allocated or auto-generate at execute", ok: Boolean(process.env.HOSTED_DSAMS_TENANT?.trim()) || process.env.HOSTED_DSAMS_ALLOW_GENERATE_TENANT === "1" },
  { id: "O-04", label: "Admin user account id (HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID)", ok: Boolean(process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim()) },
  { id: "O-06", label: "d-sams-production.local.json", ok: existsSync(configPath) },
  { id: "O-10", label: "GATE_B_VALIDATED=1", ok: process.env.GATE_B_VALIDATED === "1" },
  { id: "O-11", label: "HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1", ok: process.env.HOSTED_DSAMS_TENANT_PROVISION_APPROVED === "1" },
];

let configOk = false;
if (existsSync(configPath)) {
  try {
    const c = JSON.parse(readFileSync(configPath, "utf8"));
    configOk = ["inventoryLocations", "inventoryItems", "fbProducts"].every(
      (k) => Array.isArray(c[k]) && c[k].length > 0,
    );
  } catch {
    configOk = false;
  }
}
items.push({ id: "O-06b", label: "Production JSON master data populated", ok: configOk });

const deferred = items.filter((i) => !i.ok);
console.log(
  JSON.stringify(
    {
      event: deferred.length ? "milestone_2_owner_dependencies_pending" : "milestone_2_owner_dependencies_ready",
      ready_for_wp3_execute: deferred.length === 0,
      deferred: deferred.map((d) => d.id),
      items,
      register: "docs/implementation/BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md",
    },
    null,
    2,
  ),
);
process.exit(0);