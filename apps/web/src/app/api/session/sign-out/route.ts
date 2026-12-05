import { cookies } from "next/headers";
import { ACCESS_COOKIE, TENANT_COOKIE } from "../../../../lib/session.server";
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && !sameOrigin(request))
    return Response.json(
      { code: "origin_refused", message: "Request origin is not allowed." },
      { status: 403 },
    );
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(TENANT_COOKIE);
  return new Response(null, { status: 303, headers: { Location: "/login" } });
}

function sameOrigin(request: Request): boolean {
  try {
    const host = (
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      new URL(request.url).host
    )
      .split(",")[0]
      .trim();
    const protocol =
      request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ??
      new URL(request.url).protocol.replace(":", "");
    return (
      new URL(request.headers.get("origin") ?? "").origin ===
      new URL(`${protocol}://${host}`).origin
    );
  } catch {
    return false;
  }
}
