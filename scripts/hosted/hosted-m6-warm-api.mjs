#!/usr/bin/env node
/** Wake hosted API (Render free tier) before long smoke chains. */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { apiBase } from "./hosted-m6-http.mjs";

loadEnvLocal();
const api = apiBase();
const deadline = Date.now() + Number(process.env.M6_API_WARM_MS ?? 90_000);
let lastStatus = 0;
while (Date.now() < deadline) {
  try {
    const res = await fetch(`${api}/docs-json`, {
      signal: AbortSignal.timeout(25_000),
    });
    lastStatus = res.status;
    if (res.ok) {
      console.log(JSON.stringify({ event: "m6_api_warm_ok", status: res.status }));
      process.exit(0);
    }
  } catch {
  }
  await new Promise((r) => setTimeout(r, 3000));
}
console.log(JSON.stringify({ event: "m6_api_warm_timeout", lastStatus }));
process.exit(1);