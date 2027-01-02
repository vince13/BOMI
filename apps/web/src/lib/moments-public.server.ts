export type MomentsPublicApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

function apiBase(): string {
  const base = process.env.BOMI_API_URL ?? "http://127.0.0.1:4000";
  return base.endsWith("/") ? base : `${base}/`;
}

const ALLOWED_BINARY_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/zip"]);

export async function requestMomentsPublicJson<T>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<MomentsPublicApiResult<T>> {
  const method = init.method ?? "GET";
  const headers = new Headers({ accept: "application/json" });
  let body: string | undefined;
  if (method === "POST") {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body ?? {});
  }
  try {
    const response = await fetch(new URL(path, apiBase()), {
      method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    const payload = (await response.json().catch(() => null)) as unknown;
    if (!response.ok) {
      const record =
        payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      return {
        ok: false,
        status: [400, 403, 404, 409, 429, 503].includes(response.status) ? response.status : 503,
        code: typeof record.code === "string" ? record.code.slice(0, 100) : "request_failed",
        message:
          typeof record.message === "string"
            ? record.message.slice(0, 500)
            : "The request could not be completed.",
      };
    }
    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "service_unavailable",
      message: "BOMI Moments is temporarily unavailable.",
    };
  }
}

export async function proxyMomentsPublicBinary(
  path: string,
  disposition: "inline" | "attachment",
  fallbackFilename: string,
): Promise<Response> {
  try {
    const response = await fetch(new URL(path, apiBase()), {
      method: "GET",
      headers: { accept: "image/*, application/zip" },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
      return Response.json(
        {
          code: payload?.code ?? "media_not_found",
          message: payload?.message ?? "The media could not be loaded.",
        },
        {
          status: response.status === 404 || response.status === 403 ? response.status : 503,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    const contentType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_BINARY_TYPES.has(contentType)) {
      return Response.json(
        { code: "invalid_media", message: "The media response could not be verified." },
        { status: 502, headers: { "cache-control": "private, no-store" } },
      );
    }
    const bytes = await response.arrayBuffer();
    const safeFallback = fallbackFilename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120) || "photo";
    const upstreamDisposition = response.headers.get("content-disposition") ?? "";
    const safeUpstream =
      disposition === "attachment" && /^attachment; filename="[A-Za-z0-9._-]{1,120}"$/.test(upstreamDisposition)
        ? upstreamDisposition
        : `${disposition}; filename="${safeFallback}"`;
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": contentType,
        "content-length": String(bytes.byteLength),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-disposition": safeUpstream,
      },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The media is temporarily unavailable." },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
}
