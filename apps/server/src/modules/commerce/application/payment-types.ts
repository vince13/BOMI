import type {
  CommercePaymentIntentStatus,
  CommercePaymentProvider,
} from "@bomi/contracts";

export type PaymentProviderEventType =
  | "payment_initiated"
  | "payment_requires_action"
  | "payment_processing"
  | "payment_succeeded"
  | "payment_failed"
  | "payment_abandoned"
  | "refund_pending"
  | "refund_succeeded"
  | "refund_failed";

export type PaymentEventApplyResult =
  | "pending"
  | "applied"
  | "duplicate_ignored"
  | "rejected_amount"
  | "rejected_currency"
  | "rejected_transition"
  | "rejected_terminal_conflict";

export interface PaymentInitializeInput {
  /** Server-resolved amount in minor units; adapters must not accept browser overrides. */
  amountMinor: number;
  currencyCode: string;
  providerReference: string;
  idempotencyKey: string;
  customerEmail?: string | null;
  metadata?: Record<string, string>;
}

export interface PaymentInitializeResult {
  providerReference: string;
  status: CommercePaymentIntentStatus;
  /** Client-safe payload only (redirect URL, public key reference, etc.). */
  clientPayload: Record<string, unknown>;
}

export interface NormalizedProviderPaymentEvent {
  provider: CommercePaymentProvider;
  providerEventId: string;
  providerReference: string;
  eventType: PaymentProviderEventType;
  normalizedStatus: CommercePaymentIntentStatus;
  amountMinor: number;
  currencyCode: string;
  payloadDigest: string;
}

export type TransactionVerificationOutcome =
  | "verified"
  | "pending"
  | "failed"
  | "inconclusive"
  | "amount_mismatch"
  | "currency_mismatch"
  | "reference_mismatch";

export interface TransactionVerificationInput {
  providerReference: string;
  expectedAmountMinor: number;
  expectedCurrencyCode: string;
}

export interface TransactionVerificationResult {
  outcome: TransactionVerificationOutcome;
  providerStatus?: string;
  normalizedEvent?: NormalizedProviderPaymentEvent;
  investigationHint?: string;
}

export interface PaymentProviderAdapter {
  readonly provider: CommercePaymentProvider;
  initializePayment(input: PaymentInitializeInput): Promise<PaymentInitializeResult>;
  verifyWebhook?(headers: Record<string, string | undefined>, rawBody: string): boolean;
  normalizeWebhookEvent?(payload: unknown): NormalizedProviderPaymentEvent | null;
  verifyTransaction?(input: TransactionVerificationInput): Promise<TransactionVerificationResult>;
  supportsCapability?(capability: string): boolean;
}

export function paymentIntentTransitionAllowed(
  from: CommercePaymentIntentStatus,
  to: CommercePaymentIntentStatus,
): boolean {
  if (from === to) return true;
  switch (from) {
    case "created":
      return (
        to === "requires_action" ||
        to === "processing" ||
        to === "failed" ||
        to === "abandoned"
      );
    case "requires_action":
      return to === "processing" || to === "failed" || to === "abandoned";
    case "processing":
      return to === "succeeded" || to === "failed";
    case "succeeded":
      return to === "refund_pending";
    case "refund_pending":
      return to === "refunded_partial" || to === "refunded_full";
    default:
      return false;
  }
}