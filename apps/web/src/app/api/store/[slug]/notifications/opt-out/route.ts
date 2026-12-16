import {
  StorefrontRequestError,
  StorefrontTemplateNotConfiguredError,
  demoStorefrontEnabled,
  requestStorefrontPublic,
} from "../../../../../../lib/storefront-public.server";

interface OptOutResult {
  result: "opted_out" | "used" | "expired" | "invalid";
  channel: "email" | "sms" | null;
}

const NO_STORE_HEADERS = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};

function json(body: unknown, status: number) {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  if (demoStorefrontEnabled() || slug === "demo") {
    return json(
      { code: "demo_mode", message: "This design preview cannot change preferences." },
      409,
    );
  }
  if (request.headers.get("x-bomi-request") !== "1") {
    return json(
      { code: "csrf_refused", message: "Missing request marker." },
      403,
    );
  }
  if ((request.headers.get("content-type") ?? "").split(";")[0] !== "application/json") {
    return json({ code: "validation_failed", message: "JSON is required." }, 400);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ code: "validation_failed", message: "Valid JSON is required." }, 400);
  }
  const token =
    typeof body === "object" &&
    body !== null &&
    "token" in body &&
    typeof (body as { token?: unknown }).token === "string"
      ? (body as { token: string }).token.trim()
      : "";
  if (!token || token.length > 256) {
    return json({ code: "validation_failed", message: "A valid opt-out token is required." }, 400);
  }
  const configuredSlug = process.env.STOREFRONT_TEMPLATE_SLUG?.trim() ?? "";
  if (configuredSlug && configuredSlug !== slug) {
    return json({ result: "invalid", channel: null } satisfies OptOutResult, 200);
  }
  try {
    const result = await requestStorefrontPublic<OptOutResult>(
      "/api/v1/storefront/notifications/opt-out",
      { method: "POST", body: { token } },
    );
    return json(result, 200);
  } catch (error) {
    if (error instanceof StorefrontTemplateNotConfiguredError) {
      return json(
        { code: "storefront_not_configured", message: "This storefront is not connected yet." },
        503,
      );
    }
    if (error instanceof StorefrontRequestError) {
      return json({ code: error.code, message: error.message }, error.status);
    }
    return json(
      { code: "storefront_unavailable", message: "The storefront is unavailable." },
      503,
    );
  }
}
