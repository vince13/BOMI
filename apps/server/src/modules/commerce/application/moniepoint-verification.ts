import { createHash } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  TransactionVerificationInput,
  TransactionVerificationResult,
} from "./payment-types";

/** Moniepoint POS merchant status payload (Push Payment API, teamapt Confluence, Mar 2025). */
export function parseMoniepointMerchantStatusPayload(
  payload: unknown,
  input: TransactionVerificationInput,
): TransactionVerificationResult {
  if (!payload || typeof payload !== "object") {
    return { outcome: "inconclusive", investigationHint: "moniepoint_status_invalid" };
  }
  const data = payload as Record<string, unknown>;
  const merchantReference =
    typeof data.merchantReference === "string" ? data.merchantReference : "";
  if (!merchantReference || merchantReference !== input.providerReference) {
    return { outcome: "reference_mismatch" };
  }
  const requestAmount =
    typeof data.requestAmount === "number"
      ? data.requestAmount
      : typeof data.actualAmount === "number"
        ? data.actualAmount
        : null;
  if (requestAmount !== null && requestAmount !== input.expectedAmountMinor) {
    return { outcome: "amount_mismatch", investigationHint: "moniepoint_amount_mismatch" };
  }
  const processingStatus =
    typeof data.processingStatus === "string" ? data.processingStatus.toUpperCase() : "PENDING";
  if (processingStatus === "PENDING" || processingStatus === "PROCESSING") {
    return { outcome: "pending", providerStatus: processingStatus };
  }
  if (processingStatus === "FAILED" || processingStatus === "CANCELLED") {
    return { outcome: "failed", providerStatus: processingStatus };
  }
  if (processingStatus !== "SUCCESS" && processingStatus !== "SUCCESSFUL") {
    return { outcome: "inconclusive", providerStatus: processingStatus };
  }
  const digest = createHash("sha256").update(JSON.stringify(data), "utf8").digest("hex");
  const normalizedEvent: NormalizedProviderPaymentEvent = {
    provider: "moniepoint",
    providerEventId: `verify:${merchantReference}:${processingStatus}`,
    providerReference: merchantReference,
    eventType: "payment_succeeded",
    normalizedStatus: "succeeded",
    amountMinor: input.expectedAmountMinor,
    currencyCode: input.expectedCurrencyCode,
    payloadDigest: digest,
  };
  return { outcome: "verified", providerStatus: processingStatus, normalizedEvent };
}