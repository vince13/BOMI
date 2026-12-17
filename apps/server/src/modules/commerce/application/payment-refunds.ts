import type { CommercePaymentProviderKey } from "@bomi/contracts";
import { PaymentProviderUnsupportedError } from "./payment-provider-errors";

export type RefundRequest = {
  providerReference: string;
  amountMinor: number;
  currencyCode: string;
  idempotencyKey: string;
  reason?: string;
};

export type RefundOutcome =
  | "submitted"
  | "pending"
  | "succeeded"
  | "failed"
  | "unsupported"
  | "duplicate"
  | "mismatch"
  | "provider_unavailable";

export type RefundResult = {
  outcome: RefundOutcome;
  providerRefundId?: string;
  investigationHint?: string;
};

export interface PaymentRefundAdapter {
  readonly provider: CommercePaymentProviderKey;
  supportsRefunds(): boolean;
  requestRefund(request: RefundRequest): Promise<RefundResult>;
}

export function parsePaystackRefundWebhook(eventName: string): RefundOutcome | null {
  switch (eventName) {
    case "refund.pending":
      return "pending";
    case "refund.processing":
      return "pending";
    case "refund.processed":
      return "succeeded";
    case "refund.failed":
      return "failed";
    default:
      return null;
  }
}

export async function requestRefundWithAdapter(
  adapter: PaymentRefundAdapter,
  request: RefundRequest,
): Promise<RefundResult> {
  if (!adapter.supportsRefunds()) {
    return { outcome: "unsupported", investigationHint: "provider_refunds_not_supported" };
  }
  return adapter.requestRefund(request);
}

export class PaystackRefundAdapter implements PaymentRefundAdapter {
  readonly provider = "paystack" as const;

  supportsRefunds(): boolean {
    return true;
  }

  async requestRefund(_request: RefundRequest): Promise<RefundResult> {
    throw new PaymentProviderUnsupportedError(
      "Paystack refund HTTP is not executed without owner activation (WP4 contract only).",
    );
  }
}

export class MoniepointRefundAdapter implements PaymentRefundAdapter {
  readonly provider = "moniepoint" as const;

  supportsRefunds(): boolean {
    return false;
  }

  async requestRefund(): Promise<RefundResult> {
    return { outcome: "unsupported", investigationHint: "moniepoint_refunds_unverified" };
  }
}