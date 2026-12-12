import { NextResponse } from "next/server";
import { requestBackend } from "../../../../../lib/api.server";
import {
  customerAuthEnabled,
  readSupabaseAuthConfig,
  supabasePasswordGrant,
} from "../../../../../lib/supabase-auth.server";
import {
  ACCESS_COOKIE,
  TENANT_COOKIE,
  sessionCookieOptions,
} from "../../../../../lib/session.server";
import { REFRESH_COOKIE, accessCookieMaxAge } from "../../../../../lib/session-tokens";
import { cookies } from "next/headers";
import { isSameOrigin } from "../../../../../lib/same-origin.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { code: "origin_refused", message: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  if (!customerAuthEnabled()) {
    return NextResponse.json(
      {
        code: "customer_auth_disabled",
        message:
          "Customer email sign-in is not enabled. Set BOMI_CUSTOMER_AUTH_ENABLED=true and SUPABASE_ANON_KEY on the web host.",
      },
      { status: 503 },
    );
  }
  const config = readSupabaseAuthConfig()!;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid JSON." },
      { status: 400 },
    );
  }
  const email =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { email?: unknown }).email === "string"
      ? (body as { email: string }).email.trim()
      : "";
  const password =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { password?: unknown }).password === "string"
      ? (body as { password: string }).password
      : "";
  const tenantId =
    typeof body === "object" &&
    body !== null &&
    typeof (body as { tenantId?: unknown }).tenantId === "string"
      ? (body as { tenantId: string }).tenantId.trim()
      : undefined;

  if (!email || !password) {
    return NextResponse.json(
      { code: "validation_failed", message: "Email and password are required." },
      { status: 400 },
    );
  }

  const grant = await supabasePasswordGrant(config, email, password);
  if ("error" in grant) {
    return NextResponse.json({ code: "auth_failed", message: grant.error }, { status: 401 });
  }

  const tenants = await requestBackend<unknown>(grant.accessToken, undefined, "/api/v1/tenants", {
    method: "GET",
  });
  if (!tenants.ok) {
    const status = tenants.status === 401 ? 401 : 403;
    const code =
      tenants.code === "account_not_provisioned"
        ? "account_not_provisioned"
        : tenants.code === "unauthenticated"
          ? "auth_failed"
          : "tenant_lookup_failed";
    return NextResponse.json(
      {
        code,
        message:
          tenants.code === "account_not_provisioned"
            ? tenants.message
            : "Signed in to Supabase but no BOMI membership is linked for this account. Contact your administrator.",
      },
      { status },
    );
  }
  const list = normaliseTenantList(tenants.data);
  if (list.length === 0) {
    return NextResponse.json(
      {
        code: "no_tenant_membership",
        message: "This account has no active organisation membership in BOMI.",
      },
      { status: 403 },
    );
  }

  if (!tenantId) {
    if (list.length === 1) {
      return establishSession(grant, list[0]!.tenantId);
    }
    return NextResponse.json({
      code: "tenant_selection_required",
      tenants: list,
      message: "Select an organisation to continue.",
    });
  }
  if (!UUID.test(tenantId) || !list.some((t) => t.tenantId === tenantId)) {
    return NextResponse.json(
      { code: "tenant_not_authorised", message: "Tenant not authorised." },
      { status: 403 },
    );
  }
  return establishSession(grant, tenantId);
}

async function establishSession(
  grant: { accessToken: string; refreshToken: string; expiresIn: number },
  tenantId: string,
) {
  const accessToken = grant.accessToken;
  const session = await requestBackend<{ userAccountId?: string; tenantId?: string }>(
    accessToken,
    tenantId,
    "/api/v1/auth/session",
    { method: "GET" },
  );
  if (!session.ok || session.data.tenantId !== tenantId || !session.data.userAccountId) {
    return NextResponse.json(
      { code: "session_failed", message: "Authorised session could not be established." },
      { status: 403 },
    );
  }
  const jar = await cookies();
  jar.set(
    ACCESS_COOKIE,
    accessToken,
    sessionCookieOptions(accessCookieMaxAge(accessToken, grant.expiresIn)),
  );
  jar.set(
    TENANT_COOKIE,
    tenantId,
    sessionCookieOptions(accessCookieMaxAge(accessToken, grant.expiresIn)),
  );
  if (grant.refreshToken) {
    jar.set(REFRESH_COOKIE, grant.refreshToken, sessionCookieOptions(30 * 24 * 60 * 60));
  }
  return NextResponse.json(
    { ok: true, tenantId, userAccountId: session.data.userAccountId },
    { status: 201 },
  );
}

function normaliseTenantList(data: unknown): { tenantId: string; legalName: string }[] {
  const raw = Array.isArray(data)
    ? data
    : Array.isArray((data as { tenants?: unknown })?.tenants)
      ? (data as { tenants: unknown[] }).tenants
      : [];
  return raw
    .filter(
      (entry): entry is { tenantId: string; legalName?: string } =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as { tenantId?: unknown }).tenantId === "string",
    )
    .map((e) => ({
      tenantId: e.tenantId,
      legalName:
        typeof e.legalName === "string" && e.legalName.trim() ? e.legalName.trim() : e.tenantId,
    }));
}
