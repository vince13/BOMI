import { NextResponse } from "next/server";

const fileBytes = "BOMI evidence acceptance bytes";

/** Disposable E2E fixture only — disabled unless BOMI_E2E_FIXTURES=true (Playwright webServer). */
export async function GET(request: Request) {
  if (process.env.BOMI_E2E_FIXTURES !== "true") {
    return NextResponse.json({ code: "not_found", message: "Not found." }, { status: 404 });
  }
  const scenario = new URL(request.url).searchParams.get("scenario") ?? "ok";
  if (scenario === "missing") {
    return new NextResponse("missing", { status: 404 });
  }
  if (scenario === "expired-once") {
    return new NextResponse("expired", { status: 403 });
  }
  return new NextResponse(fileBytes, {
    status: 200,
    headers: { "content-type": "application/pdf" },
  });
}