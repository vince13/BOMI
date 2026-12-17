import { createHash, timingSafeEqual } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";
import { moniepointWebhookSecret } from "./payment-env";
import { isExplicitMockWebhook } from "./payment-webhook-security";

/**
 * Moniepoint POS / terminal / transfer-notification path only.
 * Monnify-hosted online redirect checkout is a separate product — not implemented here.
 */
export class MoniepointPaymentAdapter implements PaymentProviderAdapter {
  readonly provider = "moniepoint" as const;

  async initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    const checkoutMode = input.metadata?.checkoutMode ?? "pos_push";
    const allowed = ["pos_push", "terminal", "transfer_notification"];
    if (!allowed.includes(checkoutMode)) {
      throw new Error(
        `Moniepoint does not support checkout mode "${checkoutMode}" (online redirect is not confirmed for Moniepoint).`,
      );
    }
    return {
      providerReference: input.providerReference,
      status: "requires_action",
      clientPayload: {
        provider: "moniepoint",
        checkoutMode,
        providerReference: input.providerReference,
        action: "await_pos_or_transfer_confirmation",
        amountMinor: input.amountMinor,
        currencyCode: input.currencyCode,
        instructions:
          checkoutMode === "pos_push"
            ? "Complete payment on the Moniepoint POS terminal linked to this storefront."
            : "Follow the Moniepoint terminal or transfer-notification flow for this reference.",
      },
    };
  }

  verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): boolean {
    if (isExplicitMockWebhook(headers)) {
      return true;
    }
    const secret = moniepointWebhookSecret();
    if (!secret) {
      return false;
    }
    const provided =
      headers["x-moniepoint-signature"] ?? headers["x-webhook-signature"] ?? headers["signature"];
    if (!provided) return false;
    const digest = createHash("sha256").update(`${rawBody}:${secret}`, "utf8").digest("hex");
    try {
      return timingSafeEqual(Buffer.from(digest), Buffer.from(provided));
    } catch {
      return false;
    }
  }

  normalizeWebhookEvent(payload: unknown): NormalizedProviderPaymentEvent | null {
    if (!payload || typeof payload !== "object") return null;
    const body = payload as Record<string, unknown>;
    const providerReference =
      typeof body.providerReference === "string"
        ? body.providerReference
        : typeof body.paymentReference === "string"
          ? body.paymentReference
          : "";
    const providerEventId =
      typeof body.eventId === "string"
        ? body.eventId
        : typeof body.transactionReference === "string"
          ? body.transactionReference
          : "";
    const normalizedStatus =
      typeof body.normalizedStatus === "string" ? body.normalizedStatus : "succeeded";
    const amountMinor = typeof body.amountMinor === "number" ? body.amountMinor : 0;
    const currencyCode =
      typeof body.currencyCode === "string" ? body.currencyCode.toUpperCase() : "NGN";
    if (!providerReference || !providerEventId || amountMinor <= 0) return null;
    const digest = createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
    return {
      provider: "moniepoint",
      providerEventId,
      providerReference,
      eventType: "payment_succeeded",
      normalizedStatus: normalizedStatus as NormalizedProviderPaymentEvent["normalizedStatus"],
      amountMinor,
      currencyCode,
      payloadDigest: digest,
    };
  }
}

export function createMoniepointPaymentAdapter(): MoniepointPaymentAdapter {
  return new MoniepointPaymentAdapter();
}