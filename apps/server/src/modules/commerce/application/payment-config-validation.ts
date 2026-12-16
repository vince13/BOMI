import type { CommercePaymentProviderKey } from "@bomi/contracts";
import { paymentDenied, paymentErrorCodes } from "./payment-errors";

export type RegistryCapabilityRow = {
  provider_key: string;
  status: string;
  capabilities: Record<string, unknown>;
};

const SECRET_KEY_PATTERN = /secret|password|apikey|api_key|private/i;

export function redactProviderConfig(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      out[key] = "[redacted]";
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function capabilityIncludes(
  capabilities: Record<string, unknown>,
  dimension: string,
  candidate: string,
): boolean {
  const raw = capabilities[dimension];
  if (!Array.isArray(raw)) return false;
  return raw.some((entry) => String(entry) === candidate);
}

export function validateEnablementAgainstRegistry(
  registryByKey: Map<string, RegistryCapabilityRow>,
  provider: string,
  enabled: boolean,
  checkoutModesUsed: string[],
  paymentMethodsUsed: string[],
): void {
  const row = registryByKey.get(provider);
  if (!row) {
    throw paymentDenied(
      paymentErrorCodes.provider_not_registered,
      `Provider ${provider} is not registered.`,
    );
  }
  if (enabled && row.status !== "active") {
    throw paymentDenied(
      paymentErrorCodes.provider_inactive,
      `Provider ${provider} is not active in the registry.`,
    );
  }
  for (const mode of checkoutModesUsed) {
    if (!capabilityIncludes(row.capabilities, "checkoutModes", mode)) {
      throw paymentDenied(
        paymentErrorCodes.unsupported_checkout_mode,
        `Checkout mode ${mode} is not supported for ${provider}.`,
      );
    }
  }
  for (const method of paymentMethodsUsed) {
    if (!capabilityIncludes(row.capabilities, "paymentMethods", method)) {
      throw paymentDenied(
        paymentErrorCodes.unsupported_payment_method,
        `Payment method ${method} is not supported for ${provider}.`,
      );
    }
  }
  if (provider === "moniepoint") {
    const onlineRedirect = row.capabilities.onlineRedirectCheckout;
    if (onlineRedirect && checkoutModesUsed.includes("redirect")) {
      throw paymentDenied(
        paymentErrorCodes.unsupported_checkout_mode,
        "Moniepoint online redirect checkout is not confirmed; use pos_push, terminal, or transfer_notification.",
      );
    }
  }
}

export function assertPreferredProviderEnabled(
  preferred: CommercePaymentProviderKey,
  enablements: Array<{ provider: string; enabled: boolean }>,
): void {
  const match = enablements.find((e) => e.provider === preferred && e.enabled);
  if (!match) {
    throw paymentDenied(
      paymentErrorCodes.invalid_configuration,
      "Preferred provider must be enabled in provider enablements.",
    );
  }
}