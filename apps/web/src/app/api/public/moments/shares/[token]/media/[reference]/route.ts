import { proxyMomentsPublicBinary } from "../../../../../../../../lib/moments-public.server";

const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;
const REFERENCE = /^MOM-[A-F0-9]{10}$/;
const DERIVATIVE = new Set(["thumbnail", "original"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string; reference: string }> },
) {
  const { token, reference } = await context.params;
  if (!TOKEN.test(token) || !REFERENCE.test(reference)) {
    return Response.json(
      { code: "media_not_found", message: "Media was not found." },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  const requested = new URL(request.url).searchParams.get("derivative") ?? "thumbnail";
  const derivative = DERIVATIVE.has(requested) ? requested : "thumbnail";
  return proxyMomentsPublicBinary(
    `/api/v1/moments/public/shares/${encodeURIComponent(token)}/media/${encodeURIComponent(reference)}/content?derivative=${derivative}`,
    "inline",
    `${reference}.jpg`,
  );
}
