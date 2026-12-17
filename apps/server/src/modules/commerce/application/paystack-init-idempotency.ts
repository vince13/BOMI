import type { CommercePaymentIntentStatus } from "@bomi/contracts";

export type PaystackInitRetryDecision =
  | "allow_provider_initialize"
  | "return_existing_intent"
  | "verify_then_decide"
  | "forbidden_new_reference";

const TERMINAL_OR_IN_FLIGHT: CommercePaymentIntentStatus[] = [
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "abandoned",
  "refund_pending",
  "refunded_partial",
  "refunded_full",
];

/**
 * BOMI pins `provider_reference` on the payment intent at creation time.
 * Paystack Initialize must reuse that reference — never mint a new provider transaction on retry.
 */
export function decidePaystackInitializeRetry(
  intentStatus: CommercePaymentIntentStatus,
): PaystackInitRetryDecision {
  if (intentStatus === "created") {
    return "allow_provider_initialize";
  }
  if (TERMINAL_OR_IN_FLIGHT.includes(intentStatus)) {
    return "return_existing_intent";
  }
  return "verify_then_decide";
}

export function paystackInitializeRecoverySteps(providerReference: string): string[] {
  return [
    "Do not generate a new Paystack reference for the same checkout.",
    `Call Paystack verify API for reference ${providerReference} (server-side only).`,
    "If verify shows success, ingest via webhook or apply verification to commerce_apply_payment_provider_event.",
    "If verify shows pending, wait for webhook or poll verify with backoff (GET only).",
    "If verify shows not found and intent is still created, retry Initialize once with the same reference.",
    "If duplicate reference error from Initialize, treat as inconclusive and verify — do not create a second intent.",
    "Use storefront Idempotency-Key to return the same BOMI intent for duplicate client submits.",
  ];
}