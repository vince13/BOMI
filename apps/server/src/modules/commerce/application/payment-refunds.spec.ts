import {
  MoniepointRefundAdapter,
  PaystackRefundAdapter,
  parsePaystackRefundWebhook,
  requestRefundWithAdapter,
} from "./payment-refunds";

describe("payment refunds (WP4 contracts)", () => {
  it("maps paystack refund events", () => {
    expect(parsePaystackRefundWebhook("refund.processed")).toBe("succeeded");
    expect(parsePaystackRefundWebhook("charge.success")).toBeNull();
  });

  it("moniepoint refunds unsupported", async () => {
    const adapter = new MoniepointRefundAdapter();
    const result = await requestRefundWithAdapter(adapter, {
      providerReference: "r",
      amountMinor: 100,
      currencyCode: "NGN",
      idempotencyKey: "k",
    });
    expect(result.outcome).toBe("unsupported");
  });

  it("paystack refund HTTP not executed in WP4", async () => {
    const adapter = new PaystackRefundAdapter();
    await expect(
      adapter.requestRefund({
        providerReference: "r",
        amountMinor: 100,
        currencyCode: "NGN",
        idempotencyKey: "k",
      }),
    ).rejects.toThrow(/not executed/);
  });
});