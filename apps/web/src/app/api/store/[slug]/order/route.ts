import { cookies } from "next/headers";
import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../lib/storefront-public.server";

interface OrderResponse {
  reference: string;
  guestAccessToken?: string;
  [key: string]: unknown;
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return Response.json(
      { code: "demo_mode", message: "This design preview cannot place a real order." },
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
  if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json") {
    return Response.json(
      { code: "validation_failed", message: "JSON is required." },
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
    const order = await requestStorefrontPublic<OrderResponse>("/api/v1/storefront/orders", {
      method: "POST",
      body,
      idempotencyKey,
    });
    if (order.guestAccessToken) {
      const jar = await cookies();
      jar.set(
        "sf_order_token",
        encodeURIComponent(`${order.reference}:${order.guestAccessToken}`),
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 30 * 24 * 60 * 60,
        },
      );
    }
    const { guestAccessToken: _token, ...safeOrder } = order;
    void _token;
    return Response.json(safeOrder, { status: 201 });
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
