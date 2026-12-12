#!/usr/bin/env node
/**
 * Link a Supabase customer (by email) to the D Sams tenant and apply pilot role templates.
 *
 * Uses supported paths only:
 *  - bomi.provision_tenant_login_membership() as the application role (bomi_app) with a genuine
 *    tenant administrator actor — no superuser inserts, no trigger suppression.
 *  - POST /organisation/role-templates/:id/apply with the same administrator session (audited).
 *
 * Env: DATABASE_APP_URL (or .local/render-database-url-app.txt), SUPABASE_URL,
 *      SUPABASE_SERVICE_ROLE_KEY, SUPABASE_JWT_SECRET/ISSUER/AUDIENCE,
 *      BOMI_DSAMS_CUSTOMER_TEST_EMAIL (or BOMI_CUSTOMER_TEST_EMAIL),
 *      HOSTED_DSAMS_TENANT, HOSTED_DSAMS_BUSINESS_ID, HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID,
 *      BOMI_API_URL (default https://bomi-gtxf.onrender.com)
 */
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";

loadEnvLocal();
const email = (
  process.env.BOMI_DSAMS_CUSTOMER_TEST_EMAIL ?? process.env.BOMI_CUSTOMER_TEST_EMAIL
)?.trim();
const tenantId = process.env.HOSTED_DSAMS_TENANT?.trim() ?? "b98b020f-3696-4309-bf8d-30870d0890fa";
const businessId =
  process.env.HOSTED_DSAMS_BUSINESS_ID?.trim() ?? "4f7342ef-3379-48dc-94df-ec7c6329c752";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const stateFile = path.join(root, ".local/d-sams-provision-state.json");
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const adminActor =
  process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim() || state.adminUserAccountId || "";
const adminSubject = process.env.HOSTED_DSAMS_ADMIN_SUBJECT?.trim() || state.submitterSubject || "";
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const appFile = process.env.APP_DATABASE_URL_FILE?.trim() ?? ".local/render-database-url-app.txt";
const appUrl =
  process.env.DATABASE_APP_URL?.trim() ||
  (existsSync(appFile) ? readFileSync(appFile, "utf8").trim() : "");
const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
const jwtIssuer = process.env.SUPABASE_JWT_ISSUER?.trim();
const jwtAudience = process.env.SUPABASE_JWT_AUDIENCE?.trim() ?? "authenticated";

const ASSURANCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PILOT = "a0190180-0000-4000-8000-000000000001";
if (
  (tenantId === ASSURANCE || tenantId === PILOT) &&
  process.env.ALLOW_NON_DSAMS_PROVISION !== "1"
) {
  console.error(
    JSON.stringify({
      event: "provision_dsams_customer_refused",
      reason: "assurance/pilot tenant refused",
      tenantId,
    }),
  );
  process.exit(2);
}
if (
  !email ||
  !adminActor ||
  !adminSubject ||
  !supabaseUrl ||
  !serviceRole ||
  !appUrl ||
  !jwtSecret
) {
  console.error(
    JSON.stringify({
      event: "provision_dsams_customer_deferred",
      need: [
        "BOMI_DSAMS_CUSTOMER_TEST_EMAIL",
        "HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID",
        "SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY",
        "DATABASE_APP_URL",
        "SUPABASE_JWT_SECRET",
      ],
    }),
  );
  process.exit(2);
}

const authHeaders = { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` };
const wanted = email.toLowerCase();
async function findAuthUser() {
  const filtered = await fetch(
    `${supabaseUrl}/auth/v1/admin/users?email=${encodeURIComponent(email)}`,
    { headers: authHeaders },
  );
  const first = await filtered.json().catch(() => ({}));
  const hit = (first.users ?? []).find((u) => String(u.email ?? "").toLowerCase() === wanted);
  if (hit?.id) return hit.id;
  for (let page = 1; page <= 20; page += 1) {
    const res = await fetch(`${supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=200`, {
      headers: authHeaders,
    });
    if (!res.ok) break;
    const body = await res.json().catch(() => ({}));
    const users = body.users ?? [];
    const match = users.find((u) => String(u.email ?? "").toLowerCase() === wanted);
    if (match?.id) return match.id;
    if (users.length < 200) break;
  }
  return undefined;
}

function mintAdminToken() {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 900;
  const body = Buffer.from(
    JSON.stringify({
      sub: adminSubject,
      iss: jwtIssuer,
      aud: jwtAudience,
      exp,
    }),
  ).toString("base64url");
  const sig = createHmac("sha256", jwtSecret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

const authUserId = await findAuthUser();
if (!authUserId) {
  console.error(
    JSON.stringify({ event: "provision_dsams_customer_fail", reason: "no_supabase_user", email }),
  );
  process.exit(1);
}

// 1) Membership via the supported SECURITY DEFINER function, in the application security context.
const client = new pg.Client({ connectionString: appUrl, ssl: pgSslOption() });
await client.connect();
let userAccountId;
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id',$1,true)", [adminActor]);
  const res = await client.query(
    "SELECT bomi.provision_tenant_login_membership($1::uuid) AS account_id",
    [authUserId],
  );
  userAccountId = res.rows[0]?.account_id;
  if (!userAccountId) throw new Error("membership provisioning returned no account");
  await client.query("COMMIT");
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(
    JSON.stringify({ event: "provision_dsams_customer_fail", reason: error.message, email }),
  );
  await client.end();
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}

// 2) Grants via audited role-template application (no trigger suppression, no self-grant).
if (userAccountId === adminActor) {
  console.error(
    JSON.stringify({
      event: "provision_dsams_customer_fail",
      reason: "target equals administering admin; role templates refuse self-grants",
      email,
    }),
  );
  process.exit(1);
}
const token = mintAdminToken();
const templates = [
  "business_pilot_finance_clerk",
  "business_pilot_inventory_counter",
  "business_pilot_exception_recorder",
  "business_pilot_exception_reviewer",
];
const applied = [];
for (const templateId of templates) {
  const res = await fetch(`${apiBase}/api/v1/organisation/role-templates/${templateId}/apply`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenantId,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      actorUserAccountId: userAccountId,
      scopeType: "business",
      scopeId: businessId,
    }),
  });
  const body = await res.json().catch(() => ({}));
  applied.push({
    templateId,
    status: res.status,
    inserted: body.inserted ?? null,
    code: body.code ?? null,
  });
}

const failed = applied.filter((a) => a.status >= 300);
console.log(
  JSON.stringify(
    {
      event: failed.length ? "provision_dsams_customer_grants_warn" : "provision_dsams_customer_ok",
      email,
      tenantId,
      businessId,
      userAccountId,
      authUserId,
      applied,
    },
    null,
    2,
  ),
);
process.exit(failed.length ? 1 : 0);
