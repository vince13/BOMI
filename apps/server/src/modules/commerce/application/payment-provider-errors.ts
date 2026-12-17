/** Provider-neutral error classification (WP3). Secrets must not appear in messages. */

export type PaymentProviderErrorClass =
  | "configuration"
  | "authentication"
  | "validation"
  | "unsupported"
  | "provider_unavailable"
  | "reconciliation_conflict"
  | "timeout";

export class PaymentProviderConfigurationError extends Error {
  readonly errorClass: PaymentProviderErrorClass = "configuration";

  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderConfigurationError";
  }
}

export class PaymentProviderUnsupportedError extends Error {
  readonly errorClass: PaymentProviderErrorClass = "unsupported";

  constructor(message: string) {
    super(message);
    this.name = "PaymentProviderUnsupportedError";
  }
}

export function classifyProviderError(error: unknown): PaymentProviderErrorClass {
  if (error instanceof PaymentProviderConfigurationError) return "configuration";
  if (error instanceof PaymentProviderUnsupportedError) return "unsupported";
  const message = error instanceof Error ? error.message : String(error);
  if (/unauthorized|forbidden|signature/i.test(message)) return "authentication";
  if (/timeout|unavailable|econnreset/i.test(message)) return "provider_unavailable";
  if (/mismatch|invalid|required/i.test(message)) return "validation";
  return "provider_unavailable";
}