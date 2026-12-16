import { ApiException } from "../../../api/api-exception";

export const paymentErrorCodes = {
  payments_disabled: "payments_disabled",
  provider_ineligible: "provider_ineligible",
  provider_inactive: "provider_inactive",
  provider_not_registered: "provider_not_registered",
  unsupported_checkout_mode: "unsupported_checkout_mode",
  unsupported_payment_method: "unsupported_payment_method",
  unsupported_currency: "unsupported_currency",
  invalid_configuration: "invalid_configuration",
  order_not_payable: "order_not_payable",
  intent_not_found: "intent_not_found",
  provider_unavailable: "provider_unavailable",
  webhook_signature_invalid: "webhook_signature_invalid",
  webhook_payload_invalid: "webhook_payload_invalid",
  webhook_provider_mismatch: "webhook_provider_mismatch",
  duplicate_event: "duplicate_event",
  payment_state_conflict: "payment_state_conflict",
} as const;

export type PaymentErrorCode = (typeof paymentErrorCodes)[keyof typeof paymentErrorCodes];

export function paymentDenied(code: PaymentErrorCode, message: string): ApiException {
  const status =
    code === "webhook_signature_invalid" || code === "webhook_payload_invalid" ? 401 : 400;
  if (
    code === paymentErrorCodes.intent_not_found ||
    code === paymentErrorCodes.provider_not_registered
  ) {
    return new ApiException(404, code, message);
  }
  if (code === paymentErrorCodes.provider_unavailable) {
    return new ApiException(503, code, message);
  }
  return new ApiException(status, code, message);
}

export function mapPaymentDatabaseError(error: unknown): ApiException {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("payment permission denied")) {
    return new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (message.includes("storefront was not found") || message.includes("order was not found")) {
    return new ApiException(404, "not_found", "Resource was not found.");
  }
  if (message.includes("storefront is not authorised")) {
    return new ApiException(403, "forbidden", "Access to this resource is not allowed.");
  }
  if (message.includes("payments are not enabled")) {
    return paymentDenied(paymentErrorCodes.payments_disabled, "Storefront payments are not enabled.");
  }
  if (message.includes("not eligible")) {
    return paymentDenied(paymentErrorCodes.provider_ineligible, "Payment provider is not eligible.");
  }
  if (message.includes("not active")) {
    return paymentDenied(paymentErrorCodes.provider_inactive, "Payment provider is not active.");
  }
  if (message.includes("not registered")) {
    return paymentDenied(
      paymentErrorCodes.provider_not_registered,
      "Payment provider is not registered.",
    );
  }
  if (message.includes("no eligible payment provider")) {
    return paymentDenied(
      paymentErrorCodes.provider_ineligible,
      "No eligible payment provider for this checkout.",
    );
  }
  if (message.includes("amount is not payable")) {
    return paymentDenied(paymentErrorCodes.order_not_payable, "Order amount is not payable.");
  }
  return new ApiException(400, "payment_request_invalid", "Payment request could not be processed.");
}