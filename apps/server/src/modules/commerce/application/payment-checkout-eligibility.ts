import type { CommercePaymentProviderKey } from "@bomi/contracts";
import type { PaymentProviderCapabilities } from "./payment-provider-registry";

export type StorefrontPaymentProviderEnablement = {
  provider: CommercePaymentProviderKey;
  enabled: boolean;
};

export type RegistryProviderSnapshot = {
  providerKey: CommercePaymentProviderKey;
  displayName: string;
  status: "active" | "inactive" | "deprecated";
  capabilities: PaymentProviderCapabilities;
  sortOrder: number;
};

export type CheckoutEligibleProvider = {
  providerKey: CommercePaymentProviderKey;
  displayName: string;
  isPreferred: boolean;
  sortOrder: number;
};

function capabilityIncludes(values: string[] | undefined, candidate: string): boolean {
  if (!values?.length || !candidate) return false;
  return values.includes(candidate);
}

/**
 * Mirrors `bomi.commerce_list_checkout_payment_providers` for BFF/checkout presentation (WP2+).
 * Callers must still validate selection server-side via `commerce_create_payment_intent`.
 */
export function listCheckoutEligibleProviders(input: {
  paymentsEnabled: boolean;
  preferredProvider: CommercePaymentProviderKey;
  enablements: StorefrontPaymentProviderEnablement[];
  registry: RegistryProviderSnapshot[];
  currencyCode: string;
  checkoutMode: string;
  /** When set, providers must declare the method in capabilities.paymentMethods. */
  paymentMethod?: string | null;
}): CheckoutEligibleProvider[] {
  if (!input.paymentsEnabled) return [];

  const registryByKey = new Map(input.registry.map((entry) => [entry.providerKey, entry]));
  const enabledKeys = new Set(
    input.enablements.filter((row) => row.enabled).map((row) => row.provider),
  );

  const currency = input.currencyCode.toUpperCase();
  const eligible: CheckoutEligibleProvider[] = [];

  for (const providerKey of enabledKeys) {
    const registryRow = registryByKey.get(providerKey);
    if (!registryRow || registryRow.status !== "active") continue;
    const { capabilities } = registryRow;
    if (!capabilityIncludes(capabilities.currencies, currency)) continue;
    if (!capabilityIncludes(capabilities.checkoutModes, input.checkoutMode)) continue;
    if (
      input.paymentMethod &&
      !capabilityIncludes(capabilities.paymentMethods, input.paymentMethod)
    ) {
      continue;
    }
    eligible.push({
      providerKey,
      displayName: registryRow.displayName,
      isPreferred: providerKey === input.preferredProvider,
      sortOrder: registryRow.sortOrder,
    });
  }

  return eligible.sort(
    (left, right) =>
      left.sortOrder - right.sortOrder || left.providerKey.localeCompare(right.providerKey),
  );
}

export function resolveDefaultCheckoutProvider(
  eligible: CheckoutEligibleProvider[],
): CommercePaymentProviderKey | null {
  if (!eligible.length) return null;
  const sorted = [...eligible].sort(
    (left, right) =>
      Number(right.isPreferred) - Number(left.isPreferred) ||
      left.sortOrder - right.sortOrder ||
      left.providerKey.localeCompare(right.providerKey),
  );
  return sorted[0]?.providerKey ?? null;
}

export function isCheckoutProviderEligible(
  eligible: CheckoutEligibleProvider[],
  providerKey: CommercePaymentProviderKey,
): boolean {
  return eligible.some((row) => row.providerKey === providerKey);
}