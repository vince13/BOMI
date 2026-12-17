import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { paymentDenied, paymentErrorCodes } from "./payment-errors";
import type { PaymentProviderAdapter } from "./payment-types";
import type { TransactionVerificationInput, TransactionVerificationResult } from "./payment-types";
import { applyNormalizedProviderEvent } from "./payments";
import { paymentAdaptersOutboundEnabled } from "./payment-env";

export async function verifyTransactionWithAdapter(
  adapter: PaymentProviderAdapter,
  input: TransactionVerificationInput,
): Promise<TransactionVerificationResult> {
  if (!adapter.verifyTransaction) {
    return {
      outcome: "inconclusive",
      investigationHint: "adapter_verification_not_implemented",
    };
  }
  return adapter.verifyTransaction(input);
}

export async function applyVerificationToDatabase(
  client: SessionQueryClient,
  verification: TransactionVerificationResult,
): Promise<{ applied: boolean; applyResult?: string; outcome: TransactionVerificationResult["outcome"] }> {
  if (!verification.normalizedEvent) {
    return { applied: false, outcome: verification.outcome };
  }
  if (
    verification.outcome === "amount_mismatch" ||
    verification.outcome === "currency_mismatch" ||
    verification.outcome === "reference_mismatch"
  ) {
    throw paymentDenied(
      paymentErrorCodes.payment_state_conflict,
      "Provider verification does not match the payment intent.",
    );
  }
  const applyResult = await applyNormalizedProviderEvent(client, {
    provider: verification.normalizedEvent.provider,
    providerEventId: verification.normalizedEvent.providerEventId,
    providerReference: verification.normalizedEvent.providerReference,
    eventType: verification.normalizedEvent.eventType,
    normalizedStatus: verification.normalizedEvent.normalizedStatus,
    amountMinor: verification.normalizedEvent.amountMinor,
    currencyCode: verification.normalizedEvent.currencyCode,
    payloadDigest: verification.normalizedEvent.payloadDigest,
  });
  if (applyResult === "rejected_terminal_conflict") {
    throw paymentDenied(paymentErrorCodes.payment_state_conflict, applyResult);
  }
  return { applied: true, applyResult, outcome: verification.outcome };
}

export function outboundVerificationAllowed(): boolean {
  return paymentAdaptersOutboundEnabled();
}