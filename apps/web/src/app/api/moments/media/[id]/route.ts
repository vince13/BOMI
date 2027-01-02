import { activeSessionWithRefresh } from "../../../../../lib/session-active.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DERIVATIVE = new Set(["thumbnail", "original"]);

function apiBase(): string {
  const base = process.env.BOMI_API_URL ?? "http://127.0.0.1:4000";
  return base.endsWith("/") ? base : `${base}/`;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return Response.json(
      { code: "unauthenticated", message: "Sign in to view media." },
      { status: 401 },
    );
  }
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return Response.json({ code: "validation_failed", message: "Media is not valid." }, { status: 400 });
  }
  const url = new URL(request.url);
  const derivative = DERIVATIVE.has(url.searchParams.get("derivative") ?? "")
    ? (url.searchParams.get("derivative") as string)
    : "thumbnail";
  const headers = new Headers({
    authorization: `Bearer ${session.token}`,
    "x-tenant-id": session.tenantId,
  });
  if (session.operatingBusinessId) {
    headers.set("x-operating-business-id", session.operatingBusinessId);
  }
  try {
    const response = await fetch(
      new URL(
        `api/v1/moments/media/${encodeURIComponent(id)}/content?derivative=${derivative}`,
        apiBase(),
      ),
      {
        method: "GET",
        headers,
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
      return Response.json(
        {
          code: payload?.code ?? "media_unavailable",
          message: payload?.message ?? "The media could not be loaded.",
        },
        { status: response.status === 404 || response.status === 403 ? response.status : 503 },
      );
    }
    const bytes = await response.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": response.headers.get("content-type") ?? "application/octet-stream",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The media is temporarily unavailable." },
      { status: 503 },
    );
  }
}
