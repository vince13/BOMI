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

  it("rejects webhook when secret unset and mock mode off", () => {
    expect(adapter.verifyWebhook({}, "{}")).toBe(false);
  });

  it("rejects webhook when secret is configured but POS contract is unverified", () => {
    process.env.MONIEPOINT_WEBHOOK_SECRET = "sub_secret_example";
    expect(adapter.verifyWebhook({ "x-webhook-signature": "deadbeef" }, "{}")).toBe(false);
    delete process.env.MONIEPOINT_WEBHOOK_SECRET;
  });

  it("does not claim online redirect capability", () => {
    expect(adapter.supportsCapability?.("online_redirect_checkout")).toBe(false);
    expect(adapter.supportsCapability?.("pos_push")).toBe(true);
  });

  it("accepts explicit mock webhook only in mock mode", () => {
    process.env.PAYMENT_WEBHOOK_MOCK_MODE = "1";
    expect(
      adapter.verifyWebhook({ "x-payment-webhook-mock-signature": "test" }, "{}"),
    ).toBe(true);
    delete process.env.PAYMENT_WEBHOOK_MOCK_MODE;
  });
});