/** Server-side provider credentials — never returned from APIs or logged. */
export function paystackSecretKey(): string | null {
  const value = process.env.PAYSTACK_SECRET_KEY?.trim();
  return value || null;
}

export function paystackWebhookSecret(): string | null {
  const webhook = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  if (webhook) return webhook;
  return paystackSecretKey();
}

export function moniepointWebhookSecret(): string | null {
  const value =
    process.env.MONIEPOINT_WEBHOOK_SECRET?.trim() ||
    process.env.MONIEPOINT_SUBSCRIPTION_SECRET?.trim();
  return value || null;
}

/** Default mock: no outbound provider HTTP in this build. */
export function paymentAdaptersOutboundEnabled(): boolean {
  return process.env.PAYMENT_ADAPTERS_OUTBOUND_ENABLED === "1";
}