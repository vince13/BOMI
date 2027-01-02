import { proxyMomentsPublicBinary } from "../../../../../../../../../lib/moments-public.server";

const SLUG = /^[a-z0-9][a-z0-9-]{1,80}$/;
const REFERENCE = /^MOM-[A-F0-9]{10}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; reference: string }> },
) {
  const { slug, reference } = await context.params;
  if (!SLUG.test(slug) || !REFERENCE.test(reference)) {
    return Response.json(
      { code: "media_not_found", message: "Media was not found." },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  return proxyMomentsPublicBinary(
    `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}/media/${encodeURIComponent(reference)}/download`,
    "attachment",
    `${reference}.jpg`,
  );
}
