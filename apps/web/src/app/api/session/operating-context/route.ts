import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requestBackend } from "../../../../lib/api.server";
import { readLocalSession, sessionCookieOptions } from "../../../../lib/session.server";
import {
  TENANT_COOKIE,
  OPERATING_BUSINESS_COOKIE,
} from "../../../../lib/session-tokens";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE() {
  const session = await readLocalSession();
  if (!session) {
    return NextResponse.json(
      { code: "session_expired", message: "Sign in again to change operating business." },
      { status: 401 },
    );
  }
  const jar = await cookies();
  jar.delete(OPERATING_BUSINESS_COOKIE);
  return NextResponse.json({ ok: true, cleared: true });
}

export async function POST(request: Request) {
  const session = await readLocalSession();
  if (!session) {
    return NextResponse.json(
      { code: "session_expired", message: "Sign in again to switch business." },
      { status: 401 },
    );
  }
  const body = (await request.json().catch(() => null)) as {
    tenantId?: string;
    businessId?: string;
  } | null;
  const tenantId = typeof body?.tenantId === "string" ? body.tenantId.trim() : "";
  const businessId = typeof body?.businessId === "string" ? body.businessId.trim() : "";
  if (!UUID.test(tenantId) || !UUID.test(businessId)) {
    return NextResponse.json(
      { code: "validation_failed", message: "A valid tenant and business are required." },
      { status: 400 },
    );
  }

  const contexts = await requestBackend<
    Array<{
      tenantId: string;
      businessId: string;
    }>
  >(session.token, undefined, "/api/v1/auth/operating-contexts", { method: "GET" });
  if (!contexts.ok) {
    return NextResponse.json(
      { code: contexts.code, message: contexts.message },
      { status: contexts.status },
    );
  }
  const allowed = contexts.data.some(
    (row) => row.tenantId === tenantId && row.businessId === businessId,
  );
  if (!allowed) {
    return NextResponse.json(
      {
        code: "operating_business_not_authorised",
        message: "You are not authorised to operate in that business.",
      },
      { status: 403 },
    );
  }

  const probe = await requestBackend<{ tenantId: string; operatingBusinessId: string | null }>(
    session.token,
    tenantId,
    "/api/v1/auth/session",
    { method: "GET", operatingBusinessId: businessId },
  );
  if (!probe.ok) {
    return NextResponse.json(
      { code: probe.code, message: probe.message },
      { status: probe.status },
    );
  }

  const jar = await cookies();
  jar.set(TENANT_COOKIE, tenantId, sessionCookieOptions());
  jar.set(OPERATING_BUSINESS_COOKIE, businessId, sessionCookieOptions());
  return NextResponse.json({
    ok: true,
    tenantId,
    businessId,
    operatingBusinessId: probe.data.operatingBusinessId,
  });
}