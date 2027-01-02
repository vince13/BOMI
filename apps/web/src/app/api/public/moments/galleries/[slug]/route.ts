import { requestBackendPublic } from "../../../../../../lib/api.server";

const SLUG = /^[a-z0-9][a-z0-9-]{1,80}$/;

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (!SLUG.test(slug)) {
    return Response.json(
      { code: "gallery_not_found", message: "Gallery was not found.", status: 404 },
      { status: 404 },
    );
  }
  const result = await requestBackendPublic(
    `/api/v1/moments/public/galleries/${encodeURIComponent(slug)}`,
  );
  return result.ok
    ? Response.json(result.data, { status: 200 })
    : Response.json(
        { code: result.code, message: result.message, status: result.status },
        { status: result.status },
      );
}
