import { activeSessionWithRefresh } from "../../../../../../lib/session-active.server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function apiBase(): string {
  const base = process.env.BOMI_API_URL ?? "http://127.0.0.1:4000";
  return base.endsWith("/") ? base : `${base}/`;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await activeSessionWithRefresh();
  if (!session) {
    return Response.json(
      { code: "unauthenticated", message: "Sign in to download media." },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }
  const { id } = await context.params;
  if (!UUID.test(id)) {
    return Response.json(
      { code: "validation_failed", message: "Event is not valid." },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }
  const headers = new Headers({
    authorization: `Bearer ${session.token}`,
    "x-tenant-id": session.tenantId,
  });
  if (session.operatingBusinessId) {
    headers.set("x-operating-business-id", session.operatingBusinessId);
  }
  try {
    const response = await fetch(
      new URL(`api/v1/moments/events/${encodeURIComponent(id)}/download`, apiBase()),
      { method: "GET", headers, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(60_000) },
    );
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
      return Response.json(
        { code: payload?.code ?? "download_unavailable", message: payload?.message ?? "The gallery could not be downloaded." },
        { status: response.status === 403 || response.status === 404 || response.status === 409 ? response.status : 503, headers: { "cache-control": "private, no-store" } },
      );
    }
    const bytes = await response.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": response.headers.get("content-type") ?? "application/zip",
        "content-length": String(bytes.byteLength),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-disposition": response.headers.get("content-disposition") ?? 'attachment; filename="moments-gallery.zip"',
      },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The gallery could not be downloaded." },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}
