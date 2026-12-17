/**
 * Webhook verification policy: mock signatures only when PAYMENT_WEBHOOK_MOCK_MODE=1.
 * Missing production secrets must not enable mock acceptance.
 */

export const PAYMENT_WEBHOOK_MOCK_HEADER = "x-payment-webhook-mock-signature";
export const PAYMENT_WEBHOOK_MOCK_VALUE = "test";

export function paymentWebhookMockModeEnabled(): boolean {
  return process.env.PAYMENT_WEBHOOK_MOCK_MODE === "1";
}

export function isExplicitMockWebhook(headers: Record<string, string | undefined>): boolean {
  if (!paymentWebhookMockModeEnabled()) {
    return false;
  }
  return headers[PAYMENT_WEBHOOK_MOCK_HEADER] === PAYMENT_WEBHOOK_MOCK_VALUE;
}