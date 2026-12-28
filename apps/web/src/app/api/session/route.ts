import { cookies } from "next/headers";
import { requestBackend } from "../../../lib/api.server";
import { activeSessionWithRefresh } from "../../../lib/session-active.server";
import {
  ACCESS_COOKIE,
  TENANT_COOKIE,
  sessionCookieOptions,
} from "../../../lib/session.server";
import { accessCookieMaxAge } from "../../../lib/session-tokens";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json(403, "origin_refused", `Request origin is not allowed.`);
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 16_384) return json(400, "validation_failed", "Request is too large.");
    raw = JSON.parse(text);
  } catch {
    return json(400, "validation_failed", "A JSON session request is required.");
  }
  if (
    typeof raw !== "object" ||
    raw === null ||
    Object.keys(raw).sort().join(",") !== "tenantId,token"
  )
    return json(400, "validation_failed", "Only token and tenantId are accepted.");
  const { token, tenantId } = raw as { token: unknown; tenantId: unknown };
  if (
    typeof token !== "string" ||
    token.length < 1 ||
    token.length > 16_384 ||
    typeof tenantId !== "string" ||
    !UUID.test(tenantId)
  )
    return json(400, "validation_failed", "A valid token and tenant UUID are required.");
  const tenants = await requestBackend<unknown>(token, undefined, "/api/v1/tenants", {
    method: "GET",
  });
  if (!tenants.ok)
    return json(tenants.status, tenants.code, "Authorised tenant list could not be verified.");
  const list = Array.isArray(tenants.data)
    ? tenants.data
    : Array.isArray((tenants.data as { tenants?: unknown })?.tenants)
      ? (tenants.data as { tenants: unknown[] }).tenants
      : [];
  if (
    !list.some(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        (entry as { tenantId?: unknown }).tenantId === tenantId,
    )
  )
    return json(403, "tenant_not_authorised", "Tenant membership is not authorised.");
  const session = await requestBackend<{ userAccountId?: string; tenantId?: string }>(
    token,
    tenantId,
    "/api/v1/auth/session",
    { method: "GET" },
  );
  if (!session.ok || session.data.tenantId !== tenantId || !session.data.userAccountId)
    return json(403, "tenant_not_authorised", "Authorised session could not be established.");
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, token, sessionCookieOptions(accessCookieMaxAge(token)));
  jar.set(TENANT_COOKIE, tenantId, sessionCookieOptions(accessCookieMaxAge(token)));
  return Response.json(
    { ok: true, tenantId, userAccountId: session.data.userAccountId },
    { status: 201 },
  );
}
export async function GET() {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return Response.json(
      { authenticated: false, code: "session_expired" },
      { status: 401 },
    );
  }
  const verified = await requestBackend<{ userAccountId: string; tenantId: string }>(
    session.token,
    session.tenantId,
    "/api/v1/auth/session",
    { method: "GET" },
  );
  if (!verified.ok) return Response.json({ authenticated: false }, { status: 401 });
  return Response.json({
    authenticated: true,
    tenantId: verified.data.tenantId,
    userAccountId: verified.data.userAccountId,
  });
}
export async function DELETE() {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(TENANT_COOKIE);
  return new Response(null, { status: 204 });
}
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = (
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      new URL(request.url).host
    )
      .split(",")[0]
      .trim();
    const protocol =
      request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
      new URL(request.url).protocol.replace(":", "");
    return new URL(origin).origin === new URL(`${protocol}://${host}`).origin;
  } catch {
    return false;
  }
}
function json(status: number, code: string, message: string) {
  return Response.json({ code, message, status }, { status });
}
