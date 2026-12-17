import { PaymentProviderConfigurationError } from "./payment-provider-errors";
import { paystackSecretKey } from "./payment-env";

export const PAYSTACK_API_HOST = "api.paystack.co";

export type PaystackKeyMode = "test" | "live" | "invalid";

export function classifyPaystackSecretKey(secret: string | null): PaystackKeyMode {
  if (!secret) return "invalid";
  if (secret.startsWith("sk_test_")) return "test";
  if (secret.startsWith("sk_live_")) return "live";
  return "invalid";
}

export function paystackSandboxModeEnabled(): boolean {
  return process.env.PAYSTACK_SANDBOX_MODE === "1";
}

export function paystackSandboxExecutionAuthorized(): boolean {
  return process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED === "1";
}

export function paystackSandboxRunId(): string | null {
  const id = process.env.PAYSTACK_SANDBOX_RUN_ID?.trim();
  return id && /^[a-zA-Z0-9_-]{8,64}$/.test(id) ? id : null;
}

export function assertPaystackUrlAllowed(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new PaymentProviderConfigurationError("Paystack URL is invalid.");
  }
  if (parsed.protocol !== "https:") {
    throw new PaymentProviderConfigurationError("Paystack requests must use HTTPS.");
  }
  if (parsed.hostname !== PAYSTACK_API_HOST) {
    throw new PaymentProviderConfigurationError("Paystack outbound host is not allowed.");
  }
}

/**
 * Gates real network I/O (mock HTTP client bypasses this in tests).
 * Requires test key, sandbox mode, run id, and explicit owner execution authorization.
 */
export function assertPaystackNetworkOutboundAllowed(): void {
  const secret = paystackSecretKey();
  const mode = classifyPaystackSecretKey(secret);
  if (mode === "live") {
    throw new PaymentProviderConfigurationError(
      "Live Paystack credentials are blocked in sandbox validation scope.",
    );
  }
  if (mode !== "test") {
    throw new PaymentProviderConfigurationError("Paystack test secret key (sk_test_) is required.");
  }
  if (!paystackSandboxModeEnabled()) {
    throw new PaymentProviderConfigurationError("PAYSTACK_SANDBOX_MODE=1 is required for outbound calls.");
  }
  if (!paystackSandboxRunId()) {
    throw new PaymentProviderConfigurationError("PAYSTACK_SANDBOX_RUN_ID must be set for sandbox runs.");
  }
  if (!paystackSandboxExecutionAuthorized()) {
    throw new PaymentProviderConfigurationError(
      "PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED=1 is required before contacting Paystack.",
    );
  }
}

export function redactPaystackEvidence(text: string, secret: string | null): string {
  let out = text.slice(0, 2_000);
  if (secret) {
    out = out.split(secret).join("[REDACTED_SECRET]");
  }
  out = out.replace(/sk_test_[a-zA-Z0-9]+/g, "[REDACTED_SK]");
  out = out.replace(/sk_live_[a-zA-Z0-9]+/g, "[REDACTED_SK]");
  out = out.replace(/whsec_[a-zA-Z0-9]+/g, "[REDACTED_WHSEC]");
  out = out.replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, "Bearer [REDACTED]");
  return out;
}