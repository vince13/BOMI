#!/usr/bin/env node
/** Write tenantId + business scopeId from .local provision state into production local JSON. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");
const configPath = process.env.HOSTED_DSAMS_CONFIG?.trim() ?? path.join(root, "docs/pilot/d-sams-production.local.json");

if (!existsSync(statePath)) {
  console.error(JSON.stringify({ event: "deferred", need: "provision state" }));
  process.exit(3);
}
const state = JSON.parse(readFileSync(statePath, "utf8"));
if (!state.businessId) {
  console.error(JSON.stringify({ event: "deferred", need: "activation businessId" }));
  process.exit(3);
}

const config = existsSync(configPath) ? JSON.parse(readFileSync(configPath, "utf8")) : {};
config.tenantId = state.tenantId;
config.scope = { scopeType: "business", scopeId: state.businessId };
writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
console.log(JSON.stringify({ event: "dsams_sync_config_ok", configPath, tenantId: state.tenantId, businessId: state.businessId }));