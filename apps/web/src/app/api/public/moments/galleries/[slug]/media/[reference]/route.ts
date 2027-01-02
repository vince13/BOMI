const SLUG = /^[a-z0-9][a-z0-9-]{1,80}$/;
const REFERENCE = /^MOM-[A-F0-9]{10}$/;
const DERIVATIVE = new Set(["thumbnail", "original"]);

function apiBase(): string {
  const base = process.env.BOMI_API_URL ?? "http://127.0.0.1:4000";
  return base.endsWith("/") ? base : `${base}/`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string; reference: string }> },
) {
  const { slug, reference } = await context.params;
  if (!SLUG.test(slug) || !REFERENCE.test(reference)) {
    return Response.json(
      { code: "media_not_found", message: "Media was not found." },
      { status: 404 },
    );
  }
  const url = new URL(request.url);
  const derivative = DERIVATIVE.has(url.searchParams.get("derivative") ?? "")
    ? (url.searchParams.get("derivative") as string)
    : "thumbnail";
  try {
    const response = await fetch(
      new URL(
        `api/v1/moments/public/galleries/${encodeURIComponent(slug)}/media/${encodeURIComponent(reference)}/content?derivative=${derivative}`,
        apiBase(),
      ),
      { method: "GET", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(20_000) },
    );
    if (!response.ok) {
      return Response.json(
        { code: "media_not_found", message: "Media was not found." },
        { status: response.status === 404 ? 404 : 503 },
      );
    }
    return new Response(await response.arrayBuffer(), {
      status: 200,
      headers: {
        "content-type": response.headers.get("content-type") ?? "application/octet-stream",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The gallery media is temporarily unavailable." },
      { status: 503 },
    );
  }
}
