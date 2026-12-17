import { createHash, timingSafeEqual } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";
import { moniepointWebhookSecret } from "./payment-env";
import { isExplicitMockWebhook } from "./payment-webhook-security";
import type {
  TransactionVerificationInput,
  TransactionVerificationResult,
} from "./payment-types";
import { PaymentProviderUnsupportedError } from "./payment-provider-errors";
import { paymentAdaptersOutboundEnabled } from "./payment-env";

/**
 * Moniepoint POS / terminal / transfer-notification path only.
 * Monnify-hosted online redirect checkout is a separate product — not implemented here.
 */
const MONIEPOINT_MODES = new Set(["pos_push", "terminal", "transfer_notification"]);

export class MoniepointPaymentAdapter implements PaymentProviderAdapter {
  readonly provider = "moniepoint" as const;

  supportsCapability(capability: string): boolean {
    if (capability === "pos_push" || capability === "terminal" || capability === "transfer_notification") {
      return true;
    }
    if (capability === "online_redirect_checkout" || capability === "redirect") return false;
    if (capability === "merchant_status_lookup") return true;
    return false;
  }

  async initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    const checkoutMode = input.metadata?.checkoutMode ?? "pos_push";
    if (!MONIEPOINT_MODES.has(checkoutMode)) {
      throw new PaymentProviderUnsupportedError(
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

  async verifyTransaction(
    _input: TransactionVerificationInput,
  ): Promise<TransactionVerificationResult> {
    if (!paymentAdaptersOutboundEnabled()) {
      return {
        outcome: "inconclusive",
        investigationHint: "outbound_disabled_use_webhook_or_pos_status",
      };
    }
    return {
      outcome: "inconclusive",
      investigationHint: "moniepoint_http_verify_not_wired_without_owner_activation",
    };
  }
}

export function createMoniepointPaymentAdapter(): MoniepointPaymentAdapter {
  return new MoniepointPaymentAdapter();
}