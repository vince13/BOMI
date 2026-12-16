#!/usr/bin/env node
/** Push SC-NOT worker env from .local secret file to Render (never logs secret values). */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const apiKey = process.env.RENDER_API_KEY?.trim();
const serviceId = process.env.RENDER_BOMI_SERVICE_ID?.trim() || "srv-dcbdslflk1mc73d6v2qg";
if (!apiKey) {
  console.error(JSON.stringify({ event: "render_env_refused", reason: "RENDER_API_KEY missing" }));
  process.exit(2);
}
const secretsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.local/sc-not-secrets",
);
const files = readdirSync(secretsDir)
  .filter((name) => name.startsWith("render-env-") && name.endsWith(".json"))
  .sort();
const latest = files[files.length - 1];
if (!latest) {
  console.error(JSON.stringify({ event: "render_env_refused", reason: "no secrets file" }));
  process.exit(2);
}
const payload = JSON.parse(readFileSync(path.join(secretsDir, latest), "utf8"));
const envVars = Object.entries(payload).map(([key, value]) => ({ key, value: String(value) }));
const res = await fetch(`https://api.render.com/v1/services/${serviceId}/env-vars`, {
  method: "PUT",
  headers: {
    authorization: `Bearer ${apiKey}`,
    accept: "application/json",
    "content-type": "application/json",
  },
  body: JSON.stringify(envVars),
});
if (!res.ok) {
  const text = await res.text();
  console.error(JSON.stringify({ event: "render_env_fail", status: res.status, body: text.slice(0, 500) }));
  process.exit(1);
}
const deployRes = await fetch(`https://api.render.com/v1/services/${serviceId}/deploys`, {
  method: "POST",
  headers: {
    authorization: `Bearer ${apiKey}`,
    accept: "application/json",
    "content-type": "application/json",
  },
  body: JSON.stringify({ clearCache: "do_not_clear" }),
});
const deployBody = deployRes.ok ? await deployRes.json() : null;
console.log(
  JSON.stringify({
    event: "render_env_applied",
    keys: envVars.map((row) => row.key),
    secrets_file: latest,
    deploy_id: deployBody?.id ?? null,
    deploy_status: deployRes.status,
  }),
);