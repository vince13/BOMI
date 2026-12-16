import { createMockPaymentAdapter } from "./payment-adapters";
import { paymentIntentTransitionAllowed } from "./payment-types";

describe("payment adapters (SC-PAY WP1)", () => {
  it("mock adapter honors stable idempotency keys", async () => {
    const adapter = createMockPaymentAdapter();
    const first = await adapter.initializePayment({
      amountMinor: 15_000,
      currencyCode: "NGN",
      providerReference: "mock_ref_001",
      idempotencyKey: "idem-001",
    });
    const second = await adapter.initializePayment({
      amountMinor: 15_000,
      currencyCode: "NGN",
      providerReference: "mock_ref_001",
      idempotencyKey: "idem-001",
    });
    expect(first.clientPayload.duplicateReplay).toBe(false);
    expect(second.clientPayload.duplicateReplay).toBe(true);
  });

  it("rejects invalid amounts at adapter boundary", async () => {
    const adapter = createMockPaymentAdapter();
    await expect(
      adapter.initializePayment({
        amountMinor: 0,
        currencyCode: "NGN",
        providerReference: "mock_ref_bad",
        idempotencyKey: "idem-bad",
      }),
    ).rejects.toThrow(/amount/i);
  });

  it("mirrors database transition rules for terminal succeeded state", () => {
    expect(paymentIntentTransitionAllowed("succeeded", "failed")).toBe(false);
    expect(paymentIntentTransitionAllowed("processing", "succeeded")).toBe(true);
    expect(paymentIntentTransitionAllowed("succeeded", "refund_pending")).toBe(true);
  });
});