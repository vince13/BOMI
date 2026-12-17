import { createHash } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";
import {
  paystackLegacyWebhookSecret,
  paystackSecretKey,
  paystackWebhookSigningSecrets,
  paymentAdaptersOutboundEnabled,
} from "./payment-env";
import { verifyPaystackWebhook } from "./paystack-webhook-signature";
import { paystackInitializePayment, paystackVerifyTransaction } from "./paystack-outbound";
import { parsePaystackRefundWebhook } from "./payment-refunds";
import { isExplicitMockWebhook } from "./payment-webhook-security";
import type {
  TransactionVerificationInput,
  TransactionVerificationResult,
} from "./payment-types";
import {
  PaymentProviderConfigurationError,
  PaymentProviderUnsupportedError,
} from "./payment-provider-errors";

const PAYSTACK_CHECKOUT_MODES = new Set(["redirect", "inline"]);

export class PaystackPaymentAdapter implements PaymentProviderAdapter {
  readonly provider = "paystack" as const;

  supportsCapability(capability: string): boolean {
    if (capability === "online_redirect_checkout" || capability === "redirect") return true;
    if (capability === "inline") return true;
    if (capability === "transaction_verify") return true;
    if (capability === "webhook_hmac_sha512") return true;
    if (capability === "refunds") return true;
    return false;
  }

  async initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    const checkoutMode = input.metadata?.checkoutMode ?? "redirect";
    if (!PAYSTACK_CHECKOUT_MODES.has(checkoutMode)) {
      throw new PaymentProviderUnsupportedError(
        `Paystack does not support checkout mode "${checkoutMode}".`,
      );
    }
    if (paymentAdaptersOutboundEnabled()) {
      if (!paystackSecretKey()) {
        throw new PaymentProviderConfigurationError("Paystack secret key is not configured.");
      }
      return paystackInitializePayment(input);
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
    return verifyPaystackWebhook({
      headers,
      rawBody,
      signingSecrets: paystackWebhookSigningSecrets(),
      legacySecret: paystackLegacyWebhookSecret(),
    });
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
    const refundOutcome = typeof eventName === "string" ? parsePaystackRefundWebhook(eventName) : null;
    if (refundOutcome === "succeeded") {
      normalizedStatus = "refund_pending";
    } else if (eventName === "charge.success" || body.normalizedStatus === "succeeded") {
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

  async verifyTransaction(
    input: TransactionVerificationInput,
  ): Promise<TransactionVerificationResult> {
    if (!paymentAdaptersOutboundEnabled()) {
      return {
        outcome: "inconclusive",
        investigationHint: "outbound_disabled_use_webhook_or_enable_outbound",
      };
    }
    if (!paystackSecretKey()) {
      return { outcome: "inconclusive", investigationHint: "paystack_secret_missing" };
    }
    return paystackVerifyTransaction(input);
  }
}

export function createPaystackPaymentAdapter(): PaystackPaymentAdapter {
  return new PaystackPaymentAdapter();
}