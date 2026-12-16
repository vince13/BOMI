import {
  createDefaultPaymentProviderRegistry,
  PaymentProviderNotRegisteredError,
} from "./payment-provider-registry";

describe("payment provider registry (SC-PAY)", () => {
  it("registers Moniepoint first and Paystack second among live providers", () => {
    const registry = createDefaultPaymentProviderRegistry();
    const keys = registry
      .listRegistrations()
      .filter((r) => r.key !== "mock")
      .map((r) => r.key);
    expect(keys.indexOf("moniepoint")).toBeLessThan(keys.indexOf("paystack"));
  });

  it("rejects unknown provider keys at resolve time", () => {
    const registry = createDefaultPaymentProviderRegistry();
    expect(() => registry.resolveAdapter("unknown_gateway")).toThrow(PaymentProviderNotRegisteredError);
  });

  it("allows registering an additional provider without changing core types", () => {
    const registry = createDefaultPaymentProviderRegistry();
    registry.register({
      key: "future_provider",
      displayName: "Future",
      capabilities: {
        integrationTier: "future",
        checkoutModes: ["redirect"],
        paymentMethods: ["card"],
        webhook: { signature: "custom" },
        currencies: ["NGN"],
        refunds: false,
        splitSettlement: "none",
      },
      createAdapter: () => ({
        provider: "future_provider",
        async initializePayment() {
          return { providerReference: "x", status: "created", clientPayload: {} };
        },
      }),
    });
    expect(registry.has("future_provider")).toBe(true);
  });
});