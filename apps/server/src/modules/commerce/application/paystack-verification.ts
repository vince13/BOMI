import { createHash } from "node:crypto";
import type {
  NormalizedProviderPaymentEvent,
  TransactionVerificationInput,
  TransactionVerificationResult,
} from "./payment-types";

/** Paystack verify response `data.status` values (official docs, Dec 2025). */
const SUCCESS_STATUSES = new Set(["success"]);
const FAILED_STATUSES = new Set(["failed", "reversed"]);
const PENDING_STATUSES = new Set(["pending", "ongoing", "processing", "queued"]);

export function mapPaystackTransactionStatus(
  status: string,
): "succeeded" | "failed" | "processing" | "abandoned" {
  const normalized = status.toLowerCase();
  if (SUCCESS_STATUSES.has(normalized)) return "succeeded";
  if (FAILED_STATUSES.has(normalized)) return "failed";
  if (normalized === "abandoned") return "abandoned";
  if (PENDING_STATUSES.has(normalized)) return "processing";
  return "processing";
}

export function parsePaystackVerifyPayload(
  payload: unknown,
  input: TransactionVerificationInput,
): TransactionVerificationResult {
  if (!payload || typeof payload !== "object") {
    return { outcome: "inconclusive", investigationHint: "verify_payload_invalid" };
  }
  const body = payload as Record<string, unknown>;
  const data = (body.data && typeof body.data === "object" ? body.data : body) as Record<
    string,
    unknown
  >;
  const reference = typeof data.reference === "string" ? data.reference : "";
  if (!reference || reference !== input.providerReference) {
    return { outcome: "reference_mismatch", providerStatus: String(data.status ?? "") };
  }
  const currency =
    typeof data.currency === "string" ? data.currency.toUpperCase() : input.expectedCurrencyCode;
  if (currency !== input.expectedCurrencyCode.toUpperCase()) {
    return { outcome: "currency_mismatch", providerStatus: String(data.status ?? "") };
  }
  const amountRaw = data.amount;
  const amountMinor = typeof amountRaw === "number" ? amountRaw : Number(amountRaw);
  if (!Number.isFinite(amountMinor) || amountMinor !== input.expectedAmountMinor) {
    return {
      outcome: "amount_mismatch",
      providerStatus: String(data.status ?? ""),
      investigationHint: "verify_amount_mismatch",
    };
  }
  const providerStatus = typeof data.status === "string" ? data.status : "unknown";
  const normalizedStatus = mapPaystackTransactionStatus(providerStatus);
  if (normalizedStatus === "processing" || normalizedStatus === "abandoned") {
    return { outcome: "pending", providerStatus };
  }
  if (normalizedStatus === "failed") {
    return { outcome: "failed", providerStatus };
  }
  const providerEventId =
    typeof data.id === "number" || typeof data.id === "string"
      ? `verify:${String(data.id)}`
      : `verify:${reference}`;
  const digest = createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
  const normalizedEvent: NormalizedProviderPaymentEvent = {
    provider: "paystack",
    providerEventId,
    providerReference: reference,
    eventType: "payment_succeeded",
    normalizedStatus: "succeeded",
    amountMinor,
    currencyCode: currency,
    payloadDigest: digest,
  };
  return { outcome: "verified", providerStatus, normalizedEvent };
}