import { requestBackendPublic } from "../../../../../../../../../lib/api.server";

const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string; sessionId: string }> },
) {
  const { token, sessionId } = await context.params;
  if (!TOKEN.test(token)) return json(404, "upload_link_unavailable", "This upload link is no longer available.");
  if (!UUID.test(sessionId)) return json(400, "validation_failed", "Upload session is not valid.");
  if (request.headers.get("x-bomi-request") !== "1") {
    return json(403, "csrf_refused", "Missing request marker.");
  }
  if (!sameOrigin(request)) return json(403, "origin_refused", "Request origin is not allowed.");
  if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json") {
    return json(400, "validation_failed", "application/json is required.");
  }
  const text = await request.text();
  if (text.length > 10_000) return json(400, "validation_failed", "Request is too large.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, "validation_failed", "Valid JSON is required.");
  }
  const result = await requestBackendPublic(
    `/api/v1/moments/public/upload/${encodeURIComponent(token)}/sessions/${encodeURIComponent(sessionId)}/complete`,
    { method: "POST", body },
  );
  return result.ok
    ? Response.json(result.data, { status: 200 })
    : json(result.status, result.code, result.message);
}
