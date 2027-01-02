import { activeSessionWithRefresh } from "../../../../lib/session-active.server";
import { requestBackend, type ApiResult } from "../../../../lib/api.server";
const roots = [
  "organisation",
  "business-activations",
  "workforce",
  "workflow",
  "evidence",
  "audit",
  "business-control",
  "food-and-beverage",
  "hospitality",
  "construction",
  "ai",
  "operational",
  "onboarding",
  "forms",
  "commerce",
  "recruitment",
  "apps",
  "moments",
];
const MAX_BODY = 1_000_000;
export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, context, "GET");
}
export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, context, "POST");
}
export async function PATCH(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, context, "PATCH");
}
export async function PUT(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, context, "PUT");
}
export async function DELETE(request: Request, context: { params: Promise<{ path: string[] }> }) {
  return proxy(request, context, "DELETE");
}
async function proxy(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
) {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return json(
      401,
      "session_expired",
      "Your session has expired. Sign in again — your draft is still backed up on this device.",
    );
  }
  const token = session.token;
  const { path } = await context.params;
  if (
    !Array.isArray(path) ||
    path.length === 0 ||
    path.some(
      (part) =>
        part.length === 0 ||
        part === ".." ||
        part === "." ||
        part.includes("%") ||
        part.includes("\\") ||
        part.includes("\0") ||
        part.includes("/"),
    )
  )
    return json(400, "validation_failed", "Invalid API path.");
  const root = path[0];
  if (!roots.includes(root))
    return json(
      403,
      "permission_denied",
      "This API path is not available through the operational proxy.",
    );
  if (
    method === "PUT" &&
    !(
      root === "commerce" &&
      path.length === 3 &&
      path[1] === "notifications" &&
      (path[2] === "settings" || path[2] === "preferences")
    )
  )
    return json(403, "permission_denied", "This operation is not available through the proxy.");
  if (
    method === "PATCH" &&
    !(
      root === "apps" &&
      path.length === 4 &&
      ((path[1] === "installations" && path[3] === "config") ||
        (path[1] === "placements" && path[3] === "config") ||
        (path[1] === "channels" && path[3] === "capabilities"))
    ) &&
    !(root === "moments" && path.length >= 2) &&
    !(root === "commerce" && path.length >= 2) &&
    !(
      root === "workforce" &&
      path.length === 3 &&
      [
        "departments",
        "teams",
        "positions",
        "members",
        "employments",
        "assignments",
      ].includes(path[1] ?? "")
    ) &&
    !(root === "onboarding" && path.length >= 2) &&
    !(root === "recruitment" && path[1] === "settings" && path.length === 2) &&
    !(root === "recruitment" && path[1] === "openings" && path.length === 3) &&
    !(
      root === "organisation" &&
      path[1] === "tenant" &&
      path.length === 2
    ) &&
    !(
      root === "organisation" &&
      path[1] === "tenant" &&
      path[2] === "status" &&
      path.length === 3
    ) &&
    !(
      root === "organisation" &&
      path[1] === "businesses" &&
      path[3] === "status" &&
      path.length === 4
    ) &&
    !(
      root === "organisation" &&
      (path[1] === "access-grants" ||
        path[1] === "module-access-grants" ||
        path[1] === "module-permission-grants" ||
        path[1] === "module-activations" ||
        path[1] === "legal-entities" ||
        path[1] === "businesses" ||
        path[1] === "brands" ||
        path[1] === "branches" ||
        path[1] === "locations") &&
      path.length === 3
    ) &&
    !(
      root === "organisation" &&
      path[1] === "directory" &&
      path[2] === "memberships" &&
      path.length === 4
    ) &&
    !(
      root === "business-control" &&
      path.length === 4 &&
      path[1] === "inventory" &&
      (path[2] === "items" || path[2] === "locations")
    ) &&
    !(
      root === "business-control" &&
      path.length === 4 &&
      path[1] === "procurement" &&
      path[2] === "suppliers"
    ) &&
    !(
      root === "ai" &&
      path.length === 3 &&
      (path[1] === "provider-connections" || path[1] === "executable-models")
    ) &&
    !(root === "forms" && path.length === 2)
  )
    return json(403, "permission_denied", "This operation is not available through the proxy.");
  if (
    method === "DELETE" &&
    !(root === "ai" && path.length === 3 && path[1] === "provider-connection-tests")
  ) {
    return json(403, "permission_denied", "This operation is not available through the proxy.");
  }
  let body: unknown;
  if (method !== "GET" && method !== "DELETE") {
    if (!request.headers.get("x-bomi-request") || request.headers.get("x-bomi-request") !== "1")
      return json(403, "csrf_refused", "Missing operational request marker.");
    if (!sameOrigin(request)) return json(403, "origin_refused", "Request origin is not allowed.");
    if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json")
      return json(400, "validation_failed", "application/json is required.");
    const text = await request.text();
    if (text.length > MAX_BODY) return json(400, "validation_failed", "Request is too large.");
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, "validation_failed", "Valid JSON is required.");
    }
  }
  const inbound = new URL(request.url);
  const target = `/api/v1/${path.join("/")}${inbound.search}`;
  const result = await requestBackend(token, session.tenantId, target, {
    method,
    body,
    operatingBusinessId: session.operatingBusinessId,
  });
  return resultResponse(result);
}
function resultResponse(result: ApiResult<unknown>) {
  return result.ok
    ? Response.json(result.data, { status: 200 })
    : json(result.status, result.code, result.message);
}
function json(status: number, code: string, message: string) {
  return Response.json({ code, message, status }, { status });
}
function sameOrigin(request: Request) {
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
