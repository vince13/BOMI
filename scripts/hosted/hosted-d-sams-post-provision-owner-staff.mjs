#!/usr/bin/env node
/**
 * After D Sams activation: invite admin email (local Supabase admin if API lacks service role),
 * link membership, apply templates, add secondary workforce (no login).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");
const configPath =
  process.env.HOSTED_DSAMS_CONFIG?.trim() ?? path.join(root, "docs/pilot/d-sams-production.local.json");

if (!existsSync(statePath)) {
  console.error(JSON.stringify({ event: "deferred", need: "provision state" }));
  process.exit(3);
}
const state = JSON.parse(readFileSync(statePath, "utf8"));
if (!state.businessId) {
  console.error(JSON.stringify({ event: "deferred", need: "activation" }));
  process.exit(3);
}

let ownerStaff = {};
if (existsSync(configPath)) {
  try {
    ownerStaff = JSON.parse(readFileSync(configPath, "utf8")).ownerStaff ?? {};
  } catch {
    /* noop */
  }
}
const adminEmail =
  process.env.HOSTED_DSAMS_ADMIN_EMAIL?.trim() ?? ownerStaff.adminEmail?.trim() ?? "";
const adminName =
  process.env.HOSTED_DSAMS_ADMIN_DISPLAY_NAME?.trim() ??
  ownerStaff.adminDisplayName?.trim() ??
  "D Sams Administrator";
const staff2Name =
  process.env.HOSTED_DSAMS_STAFF2_NAME?.trim() ?? ownerStaff.secondaryStaffName?.trim() ?? "";

if (!adminEmail) {
  console.error(JSON.stringify({ event: "deferred", need: "HOSTED_DSAMS_ADMIN_EMAIL or ownerStaff.adminEmail" }));
  process.exit(3);
}

const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const tenantId = state.tenantId;
const businessId = state.businessId;
const actorSubject = state.submitterSubject;

async function api(method, p, body) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: {
      authorization: `Bearer ${mintSupabaseJwt(actorSubject)}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function inviteLocalSupabaseUser(email) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRole) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required locally for invite fallback");
  }
  const normalised = email.trim().toLowerCase();
  const inviteRes = await fetch(`${url}/auth/v1/invite`, {
    method: "POST",
    headers: {
      apikey: serviceRole,
      Authorization: `Bearer ${serviceRole}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: normalised }),
  });
  const invited = await inviteRes.json().catch(() => ({}));
  if (inviteRes.ok && (invited.id || invited.user?.id)) {
    return { authUserId: invited.id ?? invited.user.id, invited: true };
  }
  const listRes = await fetch(`${url}/auth/v1/admin/users?email=${encodeURIComponent(normalised)}`, {
    headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` },
  });
  const list = await listRes.json().catch(() => ({}));
  const existing = list.users?.find((u) => String(u.email ?? "").toLowerCase() === normalised)?.id;
  if (existing) return { authUserId: existing, invited: false };
  throw new Error(invited.msg ?? "invite_failed");
}

async function linkMembershipAdminSql(authUserId) {
  const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
  if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required");
  const client = new pg.Client({ connectionString: adminUrl, ssl: pgSslOption() });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenantId]);
    await client.query("SET session_replication_role = replica");
    const ins = await client.query(
      `INSERT INTO user_accounts (supabase_user_id, status) VALUES ($1::uuid, 'active')
       ON CONFLICT (supabase_user_id) DO UPDATE SET status = 'active'
       RETURNING id`,
      [authUserId],
    );
    let accountId = ins.rows[0]?.id;
    if (!accountId) {
      const sel = await client.query(`SELECT id FROM user_accounts WHERE supabase_user_id = $1::uuid`, [
        authUserId,
      ]);
      accountId = sel.rows[0]?.id;
    }
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active'`,
      [tenantId, accountId],
    );
    await client.query("SET session_replication_role = origin");
    await client.query("COMMIT");
    return accountId;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    await client.end();
  }
}

const results = [];
let adminUserId;

const onboard = await api("POST", "/api/v1/workforce/staff-onboarding", {
  email: adminEmail,
  legalName: adminName,
  scopeType: "business",
  scopeId: businessId,
  roleTemplateId: "business_fb_operations_admin",
});
results.push({ step: "admin_staff_onboarding_api", status: onboard.status });

if (onboard.status === 201) {
  adminUserId = onboard.data?.userAccountId;
} else if (onboard.status === 503 && onboard.data?.code === "provisioning_not_configured") {
  const inv = await inviteLocalSupabaseUser(adminEmail);
  results.push({ step: "admin_invite_local", status: 200, invited: inv.invited });
  adminUserId = await linkMembershipAdminSql(inv.authUserId);
  results.push({ step: "admin_membership_admin_sql", status: 200, userAccountId: adminUserId });

  const wf = await api("POST", "/api/v1/workforce/members", {
    legalName: adminName,
    userAccountId: adminUserId,
    scopeType: "business",
    scopeId: businessId,
    status: "active",
  });
  results.push({ step: "admin_workforce_member", status: wf.status });
  if (wf.status === 201) {
    const tenantTpl = await api("POST", "/api/v1/organisation/role-templates/tenant_bootstrap_admin/apply", {
      actorUserAccountId: adminUserId,
      scopeType: "tenant",
      scopeId: null,
    });
    results.push({ step: "admin_tenant_template", status: tenantTpl.status });
    const bizTpl = await api("POST", "/api/v1/organisation/role-templates/business_fb_operations_admin/apply", {
      actorUserAccountId: adminUserId,
      scopeType: "business",
      scopeId: businessId,
    });
    results.push({ step: "admin_business_template", status: bizTpl.status });
  }
} else {
  console.log(JSON.stringify({ event: "dsams_owner_staff_fail", results, onboard }, null, 2));
  process.exit(1);
}

if (adminUserId && onboard.status === 201) {
  const tenantTpl = await api("POST", "/api/v1/organisation/role-templates/tenant_bootstrap_admin/apply", {
    actorUserAccountId: adminUserId,
    scopeType: "tenant",
    scopeId: null,
  });
  results.push({ step: "admin_tenant_template", status: tenantTpl.status, data: tenantTpl.data });
}

if (staff2Name) {
  const member = await api("POST", "/api/v1/workforce/members", {
    legalName: staff2Name,
    scopeType: "business",
    scopeId: businessId,
    status: "active",
  });
  results.push({ step: "secondary_workforce_member", status: member.status, data: member.data });
}

state.adminInviteEmail = adminEmail;
state.adminUserAccountIdFromInvite = adminUserId ?? null;
state.secondaryStaffName = staff2Name || null;
state.productionTenant = true;
state.legalName = state.legalName ?? "D Sams Oven & Table";
delete state.disposable;
writeFileSync(statePath, JSON.stringify(state, null, 2));

console.log(
  JSON.stringify({
    event: "dsams_owner_staff_ok",
    tenantId,
    businessId,
    adminEmail,
    staff2Name: staff2Name || null,
    adminUserId,
    results,
    note: "Invite email sent if new user; configure SUPABASE_SERVICE_ROLE on Render API to avoid local fallback",
  }),
);