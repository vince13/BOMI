import type {
  CommercePaymentProviderKey,
  CommercePaymentIntentStatus,
} from "@bomi/contracts";
import { createMockPaymentAdapter } from "./payment-adapters";
import { createMoniepointPaymentAdapter } from "./moniepoint-adapter";
import { createPaystackPaymentAdapter } from "./paystack-adapter";
import type {
  NormalizedProviderPaymentEvent,
  PaymentInitializeInput,
  PaymentInitializeResult,
  PaymentProviderAdapter,
} from "./payment-types";

export interface PaymentProviderCapabilities {
  integrationTier: "test" | "primary" | "secondary" | "future";
  /** Presentation path: redirect, inline, pos_push, terminal — not the same as paymentMethods. */
  checkoutModes: string[];
  /** Instrument/channel: card, bank_transfer, ussd, pos, etc. */
  paymentMethods: string[];
  webhook: { signature: string };
  currencies: string[];
  refunds: boolean | "adapter_gated";
  splitSettlement: string;
  /** Moniepoint: POS registry path; Monnify web checkout is documented separately — not implied here. */
  onlineRedirectCheckout?: string;
}

export interface PaymentProviderRegistration {
  key: CommercePaymentProviderKey;
  displayName: string;
  capabilities: PaymentProviderCapabilities;
  createAdapter: () => PaymentProviderAdapter;
}

export class PaymentProviderNotRegisteredError extends Error {
  constructor(readonly providerKey: string) {
    super(`Payment provider is not registered: ${providerKey}`);
    this.name = "PaymentProviderNotRegisteredError";
  }
}

class UnimplementedProviderAdapter implements PaymentProviderAdapter {
  constructor(
    readonly provider: CommercePaymentProviderKey,
    readonly displayName: string,
  ) {}

  async initializePayment(_input: PaymentInitializeInput): Promise<PaymentInitializeResult> {
    throw new Error(`${this.displayName} adapter is not wired in this build (WP2+).`);
  }

  verifyWebhook(): boolean {
    return false;
  }

  normalizeWebhookEvent(): NormalizedProviderPaymentEvent | null {
    return null;
  }
}

export class PaymentProviderRegistry {
  private readonly adapters = new Map<string, PaymentProviderRegistration>();

  register(registration: PaymentProviderRegistration): void {
    if (this.adapters.has(registration.key)) {
      throw new Error(`Duplicate payment provider registration: ${registration.key}`);
    }
    this.adapters.set(registration.key, registration);
  }

  has(providerKey: string): boolean {
    return this.adapters.has(providerKey);
  }

  getRegistration(providerKey: string): PaymentProviderRegistration {
    const registration = this.adapters.get(providerKey);
    if (!registration) {
      throw new PaymentProviderNotRegisteredError(providerKey);
    }
    return registration;
  }

  /**
   * Resolves the adapter for a **server-configured** provider key (storefront settings).
   * Callers must not pass client-supplied provider keys without matching persisted configuration.
   */
  resolveAdapter(providerKey: string): PaymentProviderAdapter {
    return this.getRegistration(providerKey).createAdapter();
  }

  listRegistrations(): PaymentProviderRegistration[] {
    return [...this.adapters.values()].sort((a, b) => a.key.localeCompare(b.key));
  }
}

export function createDefaultPaymentProviderRegistry(): PaymentProviderRegistry {
  const registry = new PaymentProviderRegistry();

  registry.register({
    key: "mock",
    displayName: "Mock",
    capabilities: {
      integrationTier: "test",
      checkoutModes: ["inline"],
      paymentMethods: ["mock"],
      webhook: { signature: "none" },
      currencies: ["NGN"],
      refunds: false,
      splitSettlement: "none",
    },
    createAdapter: () => createMockPaymentAdapter(),
  });

  registry.register({
    key: "moniepoint",
    displayName: "Moniepoint",
    capabilities: {
      integrationTier: "primary",
      checkoutModes: ["pos_push", "terminal", "transfer_notification"],
      paymentMethods: ["pos", "terminal", "bank_transfer_notification"],
      webhook: { signature: "subscription_secret" },
      currencies: ["NGN"],
      refunds: "adapter_gated",
      splitSettlement: "unverified_pos_platform",
      onlineRedirectCheckout: "unconfirmed_separate_from_monnify",
    },
    createAdapter: () => createMoniepointPaymentAdapter(),
  });

  registry.register({
    key: "paystack",
    displayName: "Paystack",
    capabilities: {
      integrationTier: "secondary",
      checkoutModes: ["redirect", "inline"],
      paymentMethods: ["card", "bank_transfer", "ussd", "wallet"],
      webhook: { signature: "hmac_sha512_v1" },
      currencies: ["NGN"],
      refunds: true,
      splitSettlement: "subaccount_and_split_code",
    },
    createAdapter: () => createPaystackPaymentAdapter(),
  });

  return registry;
}

export type CanonicalPaymentWebhookResult = {
  normalizedStatus: CommercePaymentIntentStatus;
  providerEventId: string;
  providerReference: string;
  amountMinor: number;
  currencyCode: string;
  payloadDigest: string;
};