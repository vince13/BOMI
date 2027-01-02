import { requestMomentsPublicJson } from "../../../../../lib/moments-public.server";

const MAX_BODY = 16_000;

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

export async function POST(request: Request) {
  if (request.headers.get("x-bomi-request") !== "1") {
    return Response.json(
      { code: "csrf_refused", message: "Missing request marker." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }
  if (!sameOrigin(request)) {
    return Response.json(
      { code: "origin_refused", message: "Request origin is not allowed." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }
  if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json") {
    return Response.json(
      { code: "validation_failed", message: "application/json is required." },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }
  const text = await request.text();
  if (text.length > MAX_BODY) {
    return Response.json(
      { code: "validation_failed", message: "Request is too large." },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json(
      { code: "validation_failed", message: "Valid JSON is required." },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }
  const result = await requestMomentsPublicJson<{ reference: string; createdAt: string }>(
    "/api/v1/moments/public/removal-requests",
    { method: "POST", body },
  );
  return result.ok
    ? Response.json(result.data, { status: 202, headers: { "cache-control": "private, no-store" } })
    : Response.json(
        { code: result.code, message: result.message },
        { status: result.status, headers: { "cache-control": "private, no-store" } },
      );
}
