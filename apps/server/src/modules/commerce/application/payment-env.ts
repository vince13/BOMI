/** Server-side provider credentials — never returned from APIs or logged. */
export function paystackSecretKey(): string | null {
  const value = process.env.PAYSTACK_SECRET_KEY?.trim();
  return value || null;
}

/** Legacy webhook HMAC (secret key or explicit PAYSTACK_WEBHOOK_SECRET). */
export function paystackLegacyWebhookSecret(): string | null {
  const legacy = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  if (legacy) return legacy;
  return paystackSecretKey();
}

/** @deprecated use paystackLegacyWebhookSecret */
export function paystackWebhookSecret(): string | null {
  return paystackLegacyWebhookSecret();
}

/** Paystack-Signature `whsec_` signing secrets (comma-separated for rotation). */
export function paystackWebhookSigningSecrets(): string[] {
  const raw = process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("whsec_"));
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