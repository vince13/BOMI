#!/usr/bin/env node
/**
 * Build disposable M2 verification JSON (synthetic onboarding labels + assurance-shaped master data).
 * Does not use assurance/pilot tenant UUIDs — IDs filled after bootstrap/activation via sync-config.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assurancePath = path.join(root, "docs/pilot/d-sams-configuration.local.json");
const outPath = path.join(root, ".local/d-sams-disposable-verification.json");

const legal =
  process.env.HOSTED_DSAMS_LEGAL_NAME?.trim() ?? "M2 Disposable Verification (delete me)";
const location =
  process.env.HOSTED_DSAMS_PRIMARY_LOCATION_NAME?.trim() ?? "M2 Disposable Site";

let master = {
  inventoryLocations: [],
  inventoryItems: [],
  fbProducts: [],
  fbMenus: [],
  menuProductLinks: [],
  recipes: [],
};
if (existsSync(assurancePath)) {
  const a = JSON.parse(readFileSync(assurancePath, "utf8"));
  for (const k of Object.keys(master)) {
    if (Array.isArray(a[k]) && a[k].length) master[k] = a[k];
  }
}

const config = {
  _comment: "Disposable M2 verification only — not Gate B production. Tear down after tests.",
  tenantId: "00000000-0000-4000-8000-000000000099",
  scope: { scopeType: "business", scopeId: "00000000-0000-4000-8000-000000000098" },
  ...master,
  onboardingDraft: {
    business: { legalName: legal, operatingName: legal },
    proposedLocation: { name: location },
  },
};

mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(config, null, 2) + "\n");
console.log(JSON.stringify({ event: "m2_disposable_config_seeded", path: outPath, legalName: legal }));