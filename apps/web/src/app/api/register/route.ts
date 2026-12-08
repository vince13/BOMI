import { NextResponse } from "next/server";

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
          "Registration is not enabled on this environment. Supabase Auth staging must be approved and configured first.",
      },
      { status: 503 },
    );
  }
  return NextResponse.json(
    {
      code: "not_implemented",
      message: "Registration handler will call Supabase Auth when staging is approved.",
    },
    { status: 501 },
  );
}