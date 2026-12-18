import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../../../lib/storefront-public.server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; reference: string }> },
) {
  const { slug, reference } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return Response.json(
      { code: "demo_mode", message: "Design preview has no payment state." },
      { status: 409 },
    );
  }
  try {
    const intent = await requestStorefrontPublic<Record<string, unknown>>(
      `/api/v1/storefront/payments/intents/${encodeURIComponent(reference)}`,
      { method: "GET" },
    );
    return Response.json(intent);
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