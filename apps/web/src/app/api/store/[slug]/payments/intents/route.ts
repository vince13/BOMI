import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../../lib/storefront-public.server";

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return Response.json(
      { code: "demo_mode", message: "Design preview cannot start a real payment." },
      { status: 409 },
    );
  }
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return Response.json(
      { code: "idempotency_required", message: "An Idempotency-Key header is required." },
      { status: 400 },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { code: "validation_failed", message: "Valid JSON is required." },
      { status: 400 },
    );
  }
  try {
    const intent = await requestStorefrontPublic<Record<string, unknown>>(
      "/api/v1/storefront/payments/intents",
      { method: "POST", body, idempotencyKey },
    );
    return Response.json(intent, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

function errorResponse(error: unknown) {
  if (error instanceof StorefrontTemplateNotConfiguredError) {
    return Response.json(
      { code: "storefront_not_configured", message: "This storefront is not connected yet." },
      { status: 503 },
    );
  }
  if (error instanceof StorefrontRequestError) {
    return Response.json({ code: error.code, message: error.message }, { status: error.status });
  }
  return Response.json(
    { code: "storefront_unavailable", message: "The storefront is unavailable." },
    { status: 503 },
  );
}