import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requestBackend } from "../../../../lib/api.server";
import { activeSessionWithRefresh } from "../../../../lib/session-active.server";
import { sessionCookieOptions } from "../../../../lib/session.server";
import {
  OPERATING_BUSINESS_COOKIE,
  TENANT_COOKIE,
} from "../../../../lib/session-tokens";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Switch the active tenant cookie for an already-authenticated user (for example,
 * entering a freshly provisioned Model B independent tenant before its first business
 * is activated). Clears the operating-business cookie so stale host-tenant context
 * never leaks into the new tenant.
 */
export async function POST(request: Request) {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return NextResponse.json(
      { code: "session_expired", message: "Sign in again to switch organisation." },
      { status: 401 },
    );
  }
  const body = (await request.json().catch(() => null)) as { tenantId?: string } | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId.trim() : "";
  if (!UUID.test(tenantId)) {
    return NextResponse.json(
      { code: "validation_failed", message: "A valid organisation tenant ID is required." },
      { status: 400 },
    );
  }

  const tenants = await requestBackend<Array<{ tenantId: string; legalName: string }>>(
    session.token,
    undefined,
    "/api/v1/tenants",
    { method: "GET" },
  );
  if (!tenants.ok) {
    return NextResponse.json(
      { code: tenants.code, message: tenants.message },
      { status: tenants.status },
    );
  }
  if (!tenants.data.some((entry) => entry.tenantId === tenantId)) {
    return NextResponse.json(
      { code: "tenant_not_authorised", message: "You are not an active member of that organisation." },
      { status: 403 },
    );
  }

  const probe = await requestBackend<{ tenantId: string; userAccountId: string }>(
    session.token,
    tenantId,
    "/api/v1/auth/session",
    { method: "GET" },
  );
  if (!probe.ok || probe.data.tenantId !== tenantId) {
    return NextResponse.json(
      { code: "tenant_not_authorised", message: "Could not open an authorised session for that organisation." },
      { status: 403 },
    );
  }

  const jar = await cookies();
  jar.set(TENANT_COOKIE, tenantId, sessionCookieOptions());
  jar.delete(OPERATING_BUSINESS_COOKIE);
  return NextResponse.json({
    ok: true,
    tenantId,
    userAccountId: probe.data.userAccountId,
  });
}
