import { requestMomentsPublicJson } from "../../../../../../lib/moments-public.server";

const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  if (!TOKEN.test(token)) {
    return Response.json(
      { code: "share_unavailable", message: "This share link is not available." },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  const result = await requestMomentsPublicJson(
    `/api/v1/moments/public/shares/${encodeURIComponent(token)}`,
  );
  return result.ok
    ? Response.json(result.data, { status: 200, headers: { "cache-control": "private, no-store" } })
    : Response.json(
        { code: result.code, message: result.message },
        { status: result.status, headers: { "cache-control": "private, no-store" } },
      );
}
