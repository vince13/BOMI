import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../../lib/storefront-public.server";

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return Response.json({
      paymentsEnabled: false,
      codAllowed: false,
      methods: ["not_required"],
      onlineProviders: [],
      notes: { moniepointOnlineCheckout: "not_offered", posPrepaidRequiresOperatorVerification: true },
    });
  }
  const url = new URL(request.url);
  const currencyCode = url.searchParams.get("currencyCode")?.trim() ?? "NGN";
  const fulfilmentMethod = url.searchParams.get("fulfilmentMethod") === "collection" ? "collection" : "delivery";
  try {
    const options = await requestStorefrontPublic<Record<string, unknown>>(
      `/api/v1/storefront/payments/checkout-options?currencyCode=${encodeURIComponent(currencyCode)}&fulfilmentMethod=${encodeURIComponent(fulfilmentMethod)}`,
      { method: "GET" },
    );
    return Response.json(options);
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