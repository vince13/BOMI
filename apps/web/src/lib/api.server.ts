import { activeSessionWithRefresh } from "./session-active.server";

export type ApiResult<T> =
  { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const session = await activeSessionWithRefresh();
  if (!session)
    return {
      ok: false,
      status: 401,
      code: "unauthenticated",
      message: "Sign in to view this workspace.",
    };
  return requestBackend<T>(session.token, session.tenantId, path, {
    method: "GET",
    operatingBusinessId: session.operatingBusinessId,
  });
}

export async function requestBackend<T>(
  token: string | null,
  tenantId: string | undefined,
  path: string,
  init: { method: string; body?: unknown; operatingBusinessId?: string } = { method: "GET" },
): Promise<ApiResult<T>> {
  const base = process.env.BOMI_API_URL ?? "http://127.0.0.1:4000";
  let url: URL;
  try {
    url = new URL(path, ensureTrailingSlash(base));
  } catch {
    return unavailable();
  }
  const headers = new Headers({ accept: "application/json" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (tenantId) headers.set("x-tenant-id", tenantId);
  if (init.operatingBusinessId) headers.set("x-operating-business-id", init.operatingBusinessId);
  const options: RequestInit = {
    method: init.method,
    headers,
    cache: "no-store",
    redirect: "manual",
    credentials: "omit",
    signal: AbortSignal.timeout(15_000),
  };
  if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    options.body = JSON.stringify(init.body);
  }
  try {
    const response = await fetch(url, options);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok)
      return { ok: false, status: normalizeStatus(response.status), ...safeError(body) };
    return { ok: true, data: body as T };
  } catch {
    return unavailable();
  }
}

/** Unauthenticated call for public form links. The token is the only authority. */
export async function requestBackendPublic<T>(
  path: string,
  init: { method: string; body?: unknown } = { method: "GET" },
): Promise<ApiResult<T>> {
  return requestBackend<T>(null, undefined, path, init);
}

function safeError(body: unknown): { code: string; message: string } {
  if (typeof body === "object" && body !== null) {
    const code = (body as { code?: unknown }).code;
    const message = (body as { message?: unknown }).message;
    return {
      code: typeof code === "string" ? code.slice(0, 100) : "request_failed",
      message:
        typeof message === "string" ? message.slice(0, 500) : "The request could not be completed.",
    };
  }
  return { code: "request_failed", message: "The request could not be completed." };
}
function normalizeStatus(status: number): number {
  return [400, 401, 403, 409, 503].includes(status) ? status : 503;
}
function unavailable(): ApiResult<never> {
  return {
    ok: false,
    status: 503,
    code: "service_unavailable",
    message: "BOMI API is unavailable. No data has been changed.",
  };
}
function ensureTrailingSlash(value: string): string {
  return value.endsWith("/") ? value : `${value}/`;
}
