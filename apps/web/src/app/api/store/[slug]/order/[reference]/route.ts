import { cookies } from "next/headers";
import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../../lib/storefront-public.server";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string; reference: string }> },
) {
  const { slug, reference } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return Response.json(
      { code: "demo_mode", message: "This design preview has no live orders." },
      { status: 409 },
    );
  }
  const jar = await cookies();
  const raw = jar.get("sf_order_token")?.value;
  if (!raw) {
    return Response.json(
      { code: "order_not_found", message: "Order was not found." },
      { status: 404 },
    );
  }
  const [storedReference, token] = decodeURIComponent(raw).split(":");
  if (!storedReference || !token || storedReference !== reference) {
    return Response.json(
      { code: "order_not_found", message: "Order was not found." },
      { status: 404 },
    );
  }
  try {
    const order = await requestStorefrontPublic<unknown>(
      `/api/v1/storefront/orders/${encodeURIComponent(reference)}`,
      { guestToken: token },
    );
    return Response.json(order);
  } catch (error) {
    if (error instanceof StorefrontTemplateNotConfiguredError) {
      return Response.json(
        { code: "storefront_not_configured", message: "Not configured." },
        { status: 503 },
      );
    }
    if (error instanceof StorefrontRequestError) {
      return Response.json({ code: error.code, message: error.message }, { status: error.status });
    }
    return Response.json(
      { code: "storefront_unavailable", message: "Unavailable." },
      { status: 503 },
    );
  }
}
