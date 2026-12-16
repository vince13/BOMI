import { createMoniepointPaymentAdapter } from "./moniepoint-adapter";

describe("MoniepointPaymentAdapter", () => {
  const adapter = createMoniepointPaymentAdapter();

  it("supports pos_push initialization without redirect URL", async () => {
    const result = await adapter.initializePayment({
      amountMinor: 5000,
      currencyCode: "NGN",
      providerReference: "moniepoint_abc123",
      idempotencyKey: "idem-1",
      metadata: { checkoutMode: "pos_push" },
    });
    expect(result.status).toBe("requires_action");
    expect(result.clientPayload).toMatchObject({
      provider: "moniepoint",
      checkoutMode: "pos_push",
      action: "await_pos_or_transfer_confirmation",
    });
    expect(result.clientPayload).not.toHaveProperty("authorizationUrl");
  });

  it("rejects unconfirmed redirect checkout mode", async () => {
    await expect(
      adapter.initializePayment({
        amountMinor: 5000,
        currencyCode: "NGN",
        providerReference: "moniepoint_abc123",
        idempotencyKey: "idem-2",
        metadata: { checkoutMode: "redirect" },
      }),
    ).rejects.toThrow(/does not support checkout mode/);
  });

  it("verifies mock webhook signature when secret unset", () => {
    expect(
      adapter.verifyWebhook({ "x-moniepoint-mock-signature": "test" }, "{}"),
    ).toBe(true);
    expect(adapter.verifyWebhook({}, "{}")).toBe(false);
  });
});