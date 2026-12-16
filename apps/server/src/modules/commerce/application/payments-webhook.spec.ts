import { createDefaultPaymentProviderRegistry } from "./payment-provider-registry";
import type { PaymentProviderAdapter } from "./payment-types";

describe("payment webhook registry extensibility", () => {
  it("registers mock, moniepoint, and paystack adapters", () => {
    const registry = createDefaultPaymentProviderRegistry();
    for (const key of ["mock", "moniepoint", "paystack"]) {
      const adapter = registry.resolveAdapter(key);
      expect(adapter.provider).toBe(key);
      expect(typeof adapter.initializePayment).toBe("function");
    }
  });

  it("allows synthetic future provider registration", () => {
    const registry = createDefaultPaymentProviderRegistry();
    const future: PaymentProviderAdapter = {
      provider: "future_checkout",
      async initializePayment(input) {
        return {
          providerReference: input.providerReference,
          status: "requires_action",
          clientPayload: { future: true },
        };
      },
    };
    registry.register({
      key: "future_checkout",
      displayName: "Future",
      capabilities: {
        integrationTier: "future",
        checkoutModes: ["inline"],
        paymentMethods: ["wallet"],
        webhook: { signature: "custom" },
        currencies: ["NGN"],
        refunds: false,
        splitSettlement: "none",
      },
      createAdapter: () => future,
    });
    expect(registry.resolveAdapter("future_checkout").provider).toBe("future_checkout");
  });
});