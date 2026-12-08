import { NextResponse } from "next/server";
import { readSupabaseAuthConfig, supabaseSignUp } from "../../../lib/supabase-auth.server";

/** Registration contract — Supabase Auth wiring pending owner-approved staging config. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "validation_failed", message: "Invalid JSON." },
      { status: 400 },
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    typeof (body as { fullName?: unknown }).fullName !== "string" ||
    typeof (body as { email?: unknown }).email !== "string" ||
    typeof (body as { password?: unknown }).password !== "string"
  ) {
    return NextResponse.json(
      { code: "validation_failed", message: "fullName, email and password are required." },
      { status: 400 },
    );
  }
  const { fullName, email, password } = body as {
    fullName: string;
    email: string;
    password: string;
  };
  if (fullName.length < 2 || email.length < 3 || !email.includes("@") || password.length < 8) {
    return NextResponse.json(
      { code: "validation_failed", message: "Check name, email and password (min 8 characters)." },
      { status: 400 },
    );
  }
  if (process.env.BOMI_REGISTRATION_ENABLED !== "true") {
    return NextResponse.json(
      {
        code: "registration_not_configured",
        message:
          "Registration is not enabled on this environment. Set BOMI_REGISTRATION_ENABLED=true after Supabase Auth is configured.",
      },
      { status: 503 },
    );
  }
  const config = readSupabaseAuthConfig();
  if (!config) {
    return NextResponse.json(
      {
        code: "registration_not_configured",
        message: "SUPABASE_URL and SUPABASE_ANON_KEY are required on the web host.",
      },
      { status: 503 },
    );
  }
  const result = await supabaseSignUp(config, email, password, fullName);
  if ("userId" in result) {
    return NextResponse.json(
      {
        code: "registered",
        message:
          "Supabase account created. Organisation provisioning in BOMI requires a linked user_accounts row — complete owner onboarding SQL or an approved provisioning workflow before signing in.",
        supabaseUserId: result.userId,
      },
      { status: 201 },
    );
  }
  const status = result.error.includes("confirm") ? 202 : 400;
  return NextResponse.json(
    { code: status === 202 ? "registration_pending" : "registration_failed", message: result.error },
    { status },
  );
}