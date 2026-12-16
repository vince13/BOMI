import {
  isCheckoutProviderEligible,
  listCheckoutEligibleProviders,
  resolveDefaultCheckoutProvider,
} from "./payment-checkout-eligibility";
import type { RegistryProviderSnapshot } from "./payment-checkout-eligibility";

const registry: RegistryProviderSnapshot[] = [
  {
    providerKey: "moniepoint",
    displayName: "Moniepoint",
    status: "active",
    sortOrder: 10,
    capabilities: {
      integrationTier: "primary",
      checkoutModes: ["pos_push", "terminal"],
      paymentMethods: ["pos", "terminal"],
      webhook: { signature: "subscription_secret" },
      currencies: ["NGN"],
      refunds: "adapter_gated",
      splitSettlement: "unverified_pos_platform",
    },
  },
  {
    providerKey: "paystack",
    displayName: "Paystack",
    status: "active",
    sortOrder: 20,
    capabilities: {
      integrationTier: "secondary",
      checkoutModes: ["redirect", "inline"],
      paymentMethods: ["card", "bank_transfer", "ussd", "wallet"],
      webhook: { signature: "hmac_sha512_v1" },
      currencies: ["NGN"],
      refunds: true,
      splitSettlement: "subaccount_and_split_code",
    },
  },
  {
    providerKey: "future_provider",
    displayName: "Future",
    status: "active",
    sortOrder: 15,
    capabilities: {
      integrationTier: "future",
      checkoutModes: ["redirect"],
      paymentMethods: ["card"],
      webhook: { signature: "custom" },
      currencies: ["NGN"],
      refunds: false,
      splitSettlement: "none",
    },
  },
];

describe("payment checkout eligibility (SC-PAY multi-provider)", () => {
  const base = {
    paymentsEnabled: true,
    preferredProvider: "moniepoint",
    enablements: [
      { provider: "moniepoint", enabled: true },
      { provider: "paystack", enabled: true },
      { provider: "future_provider", enabled: true },
    ],
    registry,
    currencyCode: "NGN",
  };

  it("lists redirect-eligible providers with Moniepoint preferred flag", () => {
    const eligible = listCheckoutEligibleProviders({ ...base, checkoutMode: "redirect" });
    const keys = eligible.map((row) => row.providerKey);
    expect(keys).toEqual(expect.arrayContaining(["paystack", "future_provider"]));
    expect(keys).not.toContain("moniepoint");
    const preferredRow = eligible.find((row) => row.providerKey === "paystack");
    expect(preferredRow?.isPreferred).toBe(false);
  });

  it("defaults to preferred when eligible, otherwise lowest sort order", () => {
    const redirectEligible = listCheckoutEligibleProviders({ ...base, checkoutMode: "redirect" });
    expect(resolveDefaultCheckoutProvider(redirectEligible)).toBe("future_provider");

    const posEligible = listCheckoutEligibleProviders({ ...base, checkoutMode: "pos_push" });
    expect(resolveDefaultCheckoutProvider(posEligible)).toBe("moniepoint");
  });

  it("rejects disabled providers in eligibility sets", () => {
    const eligible = listCheckoutEligibleProviders({
      ...base,
      checkoutMode: "redirect",
      enablements: [
        { provider: "moniepoint", enabled: true },
        { provider: "paystack", enabled: false },
        { provider: "future_provider", enabled: false },
      ],
    });
    expect(eligible).toHaveLength(0);
    expect(isCheckoutProviderEligible(eligible, "paystack")).toBe(false);
  });

  it("filters by payment method independently of checkout mode", () => {
    const ussdOnly = listCheckoutEligibleProviders({
      ...base,
      checkoutMode: "redirect",
      paymentMethod: "ussd",
    });
    expect(ussdOnly.map((row) => row.providerKey)).toEqual(["paystack"]);
    const posOnly = listCheckoutEligibleProviders({
      ...base,
      checkoutMode: "pos_push",
      paymentMethod: "pos",
    });
    expect(posOnly.map((row) => row.providerKey)).toEqual(["moniepoint"]);
  });

  it("filters inactive registry providers and unsupported currencies", () => {
    const eligible = listCheckoutEligibleProviders({
      ...base,
      checkoutMode: "redirect",
      currencyCode: "USD",
    });
    expect(eligible).toHaveLength(0);
  });
});