#!/usr/bin/env node
/**
 * M6.08 — Verify Render API has Supabase service credentials for invites.
 *
 * Invites are handled by the Nest API (Render), not the Vercel PWA proxy.
 * Vercel `SUPABASE_SERVICE_ROLE_KEY` is unused by current architecture.
 *
 * Probes POST organisation/directory/tenant-invites with the known admin email
 * (resolve-only path; should not send a new invite).
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { apiReq, dsamsHttpContext, mintJwt } from "./hosted-m6-http.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function adminInviteEmail() {
  const statePath = path.join(root, ".local/d-sams-provision-state.json");
  if (existsSync(statePath)) {
    try {
      const state = JSON.parse(readFileSync(statePath, "utf8"));
      if (state.adminInviteEmail) return String(state.adminInviteEmail).trim();
    } catch {
      /* ignore */
    }
  }
  return process.env.M6_INVITE_PROBE_EMAIL?.trim() ?? "";
}

const ctx = dsamsHttpContext();
const email = adminInviteEmail();
if (!ctx.tenantId || !ctx.subject) {
  console.log(
    JSON.stringify({
      event: "m6_invite_posture_fail",
      reason: "missing_tenant_or_subject",
      hint: "pnpm m6:resolve-dsams and set SUPABASE_JWT_SECRET in .env.local",
    }),
  );
  process.exit(1);
}
if (!email) {
  console.log(
    JSON.stringify({
      event: "m6_invite_posture_deferred",
      reason: "no_probe_email",
      hint: "Set M6_INVITE_PROBE_EMAIL or keep .local/d-sams-provision-state.json",
    }),
  );
  process.exit(0);
}

const inviteActorSubject =
  process.env.M6_INVITE_ACTOR_SUBJECT?.trim() ??
  ctx.submitterSubject ??
  ctx.subject;
const jwt =
  process.env.HOSTED_DSAMS_ADMIN_JWT?.trim() ??
  (inviteActorSubject ? mintJwt(inviteActorSubject) : "");
if (!jwt) {
  console.log(JSON.stringify({ event: "m6_invite_posture_fail", reason: "jwt_mint_failed" }));
  process.exit(1);
}

const res = await apiReq(jwt, ctx.tenantId, "POST", "/api/v1/organisation/directory/tenant-invites", {
  email,
});

const code = res.data?.code ?? res.data?.status;
const provisioningConfigured =
  res.status !== 503 && code !== "provisioning_not_configured";
const ok =
  res.status === 201 ||
  (res.status === 403 && (code === "permission_denied" || code === "invite_failed"));
const supabaseConfigured = code !== "provisioning_not_configured";

console.log(
  JSON.stringify(
    {
      event:
        ok && provisioningConfigured && supabaseConfigured
          ? "m6_invite_posture_ok"
          : "m6_invite_posture_fail",
      step_6_08:
        supabaseConfigured && provisioningConfigured
          ? ok
            ? "PASS"
            : "CHECK_ACTOR_MAY_PROVISION_OR_INVITE_EMAIL"
          : "SET_ON_RENDER_API",
      http_message: res.data?.message,
      render_required_env: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
      likely_missing_on_render:
        code === "provisioning_not_configured"
          ? "SUPABASE_URL and/or SUPABASE_SERVICE_ROLE_KEY on Render service BOMI (bomi-gtxf)"
          : undefined,
      vercel_service_role_note:
        "SUPABASE_SERVICE_ROLE_KEY on Vercel does not power invites; both URL + service role must be on Render API.",
      local_service_role: process.env.SUPABASE_SERVICE_ROLE_KEY ? "SET_LOCAL_ONLY" : "unset",
      tenantId: ctx.tenantId,
      http_status: res.status,
      code,
      invited: res.data?.invited,
    },
    null,
    2,
  ),
);

process.exit(ok && provisioningConfigured && supabaseConfigured ? 0 : 1);