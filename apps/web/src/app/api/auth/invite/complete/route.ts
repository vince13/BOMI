import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  readSupabaseAuthConfig,
  supabaseUpdatePassword,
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
  const jar = await cookies();
  const accessToken = jar.get(INVITE_COOKIE)?.value;
  if (!accessToken) {
    return NextResponse.json(
      {
        code: "invite_session_missing",
        message: "Open the invitation link again to set a password.",
      },
      { status: 401 },
    );
  }
  const text = await request.text().catch(() => "");
  if (!text || text.length > 4_096) {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid request." },
      { status: 400 },
    );
  }
  let password = "";
  try {
    const body = JSON.parse(text) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid JSON." },
      { status: 400 },
    );
  }
  if (password.length < 8 || password.length > 72) {
    return NextResponse.json(
      { code: "validation_failed", message: "Use a password of 8–72 characters." },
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
  const result = await supabaseUpdatePassword(config, accessToken, password);
  if ("error" in result) {
    return NextResponse.json({ code: "password_not_set", message: result.error }, { status: 400 });
  }
  jar.set(INVITE_COOKIE, "", { ...inviteCookieOptions(0), maxAge: 0 });
  return NextResponse.json({ ok: true }, { status: 200 });
}
