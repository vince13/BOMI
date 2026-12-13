import { NextResponse } from "next/server";
import { isSameOrigin } from "../../../../../lib/same-origin.server";
import {
  readSupabaseAuthConfig,
  supabasePasswordRecovery,
} from "../../../../../lib/supabase-auth.server";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { code: "origin_refused", message: "Request origin is not allowed." },
      { status: 403 },
    );
  }
  const text = await request.text().catch(() => "");
  if (!text || text.length > 4_096) {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid request." },
      { status: 400 },
    );
  }
  let email = "";
  try {
    const body = JSON.parse(text) as { email?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  } catch {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid JSON." },
      { status: 400 },
    );
  }
  if (!EMAIL.test(email)) {
    return NextResponse.json(
      { code: "validation_failed", message: "Enter a valid email address." },
      { status: 400 },
    );
  }
  const config = readSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      { code: "auth_not_configured", message: "Password recovery is not configured on this host." },
      { status: 503 },
    );
  }
  const redirectTo = new URL("/auth/callback", request.url).toString();
  const result = await supabasePasswordRecovery(config, email, redirectTo);
  if ("error" in result) {
    return NextResponse.json({ code: "recovery_failed", message: result.error }, { status: 400 });
  }
  return NextResponse.json(
    {
      ok: true,
      message: "If that email belongs to an account, a password-reset link has been sent.",
    },
    { status: 201 },
  );
}
