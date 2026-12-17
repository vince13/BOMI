import { createHash } from "node:crypto";
import type { CommercePaymentProviderKey } from "@bomi/contracts";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";
import { isExplicitMockWebhook } from "./payment-webhook-security";

export type { PaymentProviderAdapter } from "./payment-types";
export { createDefaultPaymentProviderRegistry } from "./payment-provider-registry";

export class MockPaymentAdapter implements PaymentProviderAdapter {
  readonly provider: CommercePaymentProviderKey = "mock";

  readonly seenIdempotencyKeys = new Set<string>();

  async initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
      throw new Error("Mock payment amount is invalid.");
    }
    if (!/^[A-Z]{3}$/.test(input.currencyCode)) {
      throw new Error("Mock payment currency is invalid.");
    }
    const duplicate = this.seenIdempotencyKeys.has(input.idempotencyKey);
    if (!duplicate) {
      this.seenIdempotencyKeys.add(input.idempotencyKey);
    }
    return {
      providerReference: input.providerReference,
      status: "processing",
      clientPayload: {
        mock: true,
        authorizeUrl: `/mock-pay/${encodeURIComponent(input.providerReference)}`,
        duplicateReplay: duplicate,
      },
    };
  }

  verifyWebhook(headers: Record<string, string | undefined>, _rawBody: string): boolean {
    return isExplicitMockWebhook(headers);
  }

  supportsCapability(capability: string): boolean {
    return capability === "mock_checkout" || capability === "mock_webhook";
  }

  async verifyTransaction() {
    return {
      outcome: "inconclusive" as const,
      investigationHint: "mock_provider_use_webhook",
    };
  }

  normalizeWebhookEvent(payload: unknown): NormalizedProviderPaymentEvent | null {
    if (!payload || typeof payload !== "object") return null;
    const body = payload as Record<string, unknown>;
    const providerReference =
      typeof body.providerReference === "string" ? body.providerReference : "";
    const providerEventId = typeof body.providerEventId === "string" ? body.providerEventId : "";
    const normalizedStatus = typeof body.normalizedStatus === "string" ? body.normalizedStatus : "";
    const amountMinor = typeof body.amountMinor === "number" ? body.amountMinor : 0;
    const currencyCode = typeof body.currencyCode === "string" ? body.currencyCode : "";
    if (!providerReference || !providerEventId || !normalizedStatus || amountMinor <= 0) {
      return null;
    }
    const digest = createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
    return {
      provider: "mock",
      providerEventId,
      providerReference,
      eventType: "payment_succeeded",
      normalizedStatus: normalizedStatus as NormalizedProviderPaymentEvent["normalizedStatus"],
      amountMinor,
      currencyCode: currencyCode.toUpperCase(),
      payloadDigest: digest,
    };
  }
}

export function createMockPaymentAdapter(): MockPaymentAdapter {
  return new MockPaymentAdapter();
}