import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  readSupabaseAuthConfig,
  supabaseUserForToken,
} from "../../../../../lib/supabase-auth.server";
import { isSameOrigin } from "../../../../../lib/same-origin.server";
import { INVITE_COOKIE, inviteCookieOptions } from "../../../../../lib/invite-session.server";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { code: "origin_refused", message: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  const text = await request.text().catch(() => "");
  if (!text || text.length > 16_384) {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid request." },
      { status: 400 },
    );
  }
  let accessToken = "";
  try {
    const body = JSON.parse(text) as { accessToken?: unknown };
    accessToken = typeof body.accessToken === "string" ? body.accessToken.trim() : "";
  } catch {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid JSON." },
      { status: 400 },
    );
  }
  if (accessToken.length < 20 || accessToken.length > 16_384) {
    return NextResponse.json(
      { code: "validation_failed", message: "A valid invite token is required." },
      { status: 400 },
    );
  }
  const config = readSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      { code: "auth_not_configured", message: "Authentication is not configured on this host." },
      { status: 503 },
    );
  }
  const user = await supabaseUserForToken(config, accessToken);
  if ("error" in user) {
    return NextResponse.json(
      {
        code: "invite_invalid",
        message: "This invitation or recovery link is invalid or has expired.",
      },
      { status: 401 },
    );
  }
  const jar = await cookies();
  jar.set(INVITE_COOKIE, accessToken, inviteCookieOptions());
  return NextResponse.json({ ok: true, email: user.email ?? null }, { status: 201 });
}
