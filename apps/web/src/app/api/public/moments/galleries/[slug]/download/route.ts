import { proxyMomentsPublicBinary } from "../../../../../../../lib/moments-public.server";

const SLUG = /^[a-z0-9][a-z0-9-]{1,80}$/;

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!SLUG.test(slug)) {
    return Response.json(
      { code: "gallery_not_found", message: "Gallery was not found." },
      { status: 404, headers: { "cache-control": "private, no-store" } },
    );
  }
  return proxyMomentsPublicBinary(
    `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}/download`,
    "attachment",
    "bomi-moments-photos.zip",
  );
}
