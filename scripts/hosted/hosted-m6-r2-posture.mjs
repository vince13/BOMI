#!/usr/bin/env node
/** M6.09 — Evidence / R2 posture on hosted API (D Sams tenant). */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { apiReq, dsamsHttpContext, mintJwt } from "./hosted-m6-http.mjs";

loadEnvLocal();

const ctx = dsamsHttpContext();
const jwt = process.env.HOSTED_DSAMS_ADMIN_JWT?.trim() ?? mintJwt(ctx.submitterSubject ?? ctx.subject);
if (!jwt || !ctx.tenantId) {
  console.log(JSON.stringify({ event: "m6_r2_posture_deferred", reason: "missing_context" }));
  process.exit(0);
}

const cap = await apiReq(jwt, ctx.tenantId, "GET", "/api/v1/evidence/capabilities");
const payload = cap.data ?? {};
const bytesReady = Boolean(payload.uploadSupported && payload.r2Configured);
const metadataOk = cap.status === 200;

console.log(
  JSON.stringify(
    {
      event: metadataOk ? "m6_r2_posture_ok" : "m6_r2_posture_partial",
      step_6_09: bytesReady
        ? "R2_BYTES_LIKELY_ENABLED"
        : "METADATA_ONLY_PILOT_ACCEPTED",
      http_status: cap.status,
      capabilities: payload,
      policy:
        "Pilot may record evidence metadata in BOMI; file bytes optional until owner enables R2 upload round-trip.",
    },
    null,
    2,
  ),
);

process.exit(metadataOk ? 0 : 1);