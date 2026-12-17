import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";
import { paystackSecretKey, paystackWebhookSecret, paymentAdaptersOutboundEnabled } from "./payment-env";
import { isExplicitMockWebhook } from "./payment-webhook-security";

export class PaystackPaymentAdapter implements PaymentProviderAdapter {
  readonly provider = "paystack" as const;

  async initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    const checkoutMode = input.metadata?.checkoutMode ?? "redirect";
    if (checkoutMode !== "redirect" && checkoutMode !== "inline") {
      throw new Error(`Paystack does not support checkout mode "${checkoutMode}".`);
    }
    const secret = paystackSecretKey();
    if (secret && paymentAdaptersOutboundEnabled()) {
      throw new Error(
        "Outbound Paystack initialization is disabled in this environment (WP2 mock-only).",
      );
    }
    const reference = input.providerReference;
    return {
      providerReference: reference,
      status: "requires_action",
      clientPayload: {
        provider: "paystack",
        mode: "simulated",
        checkoutMode,
        reference,
        authorizationUrl: `https://checkout.paystack.com/simulated/${encodeURIComponent(reference)}`,
        accessCode: `SIM_${reference.slice(-12)}`,
        amountMinor: input.amountMinor,
        currencyCode: input.currencyCode,
      },
    };
  }

  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): boolean {
    if (isExplicitMockWebhook(headers)) {
      return true;
    }
    const secret = paystackWebhookSecret();
    if (!secret) {
      return false;
    }
    const signature = headers["x-paystack-signature"];
    if (!signature) return false;
    const digest = createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");
    try {
      return timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
    } catch {
      return false;
    }
  }

  normalizeWebhookEvent(payload: unknown): NormalizedProviderPaymentEvent | null {
    if (!payload || typeof payload !== "object") return null;
    const body = payload as Record<string, unknown>;
    const event = (body.data && typeof body.data === "object" ? body.data : body) as Record<
      string,
      unknown
    >;
    const providerReference =
      typeof event.reference === "string"
        ? event.reference
        : typeof body.providerReference === "string"
          ? body.providerReference
          : "";
    const providerEventId =
      typeof body.id === "string" || typeof body.id === "number"
        ? String(body.id)
        : typeof body.providerEventId === "string"
          ? body.providerEventId
          : "";
    let normalizedStatus: NormalizedProviderPaymentEvent["normalizedStatus"] = "processing";
    const eventName = typeof body.event === "string" ? body.event : "";
    if (eventName === "charge.success" || body.normalizedStatus === "succeeded") {
      normalizedStatus = "succeeded";
    } else if (eventName.includes("failed") || body.normalizedStatus === "failed") {
      normalizedStatus = "failed";
    }
    const amountRaw = event.amount ?? body.amountMinor;
    const amountMinor =
      typeof amountRaw === "number"
        ? event.currency === "NGN" || body.currencyCode === "NGN"
          ? amountRaw
          : amountRaw
        : 0;
    const currencyCode =
      typeof event.currency === "string"
        ? event.currency.toUpperCase()
        : typeof body.currencyCode === "string"
          ? body.currencyCode.toUpperCase()
          : "NGN";
    if (!providerReference || !providerEventId || amountMinor <= 0) return null;
    const digest = createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
    return {
      provider: "paystack",
      providerEventId,
      providerReference,
      eventType: normalizedStatus === "succeeded" ? "payment_succeeded" : "payment_processing",
      normalizedStatus,
      amountMinor,
      currencyCode,
      payloadDigest: digest,
    };
  }
}

export function createPaystackPaymentAdapter(): PaystackPaymentAdapter {
  return new PaystackPaymentAdapter();
}