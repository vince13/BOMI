import { createHmac } from "node:crypto";
import { createPaystackPaymentAdapter } from "./paystack-adapter";

describe("PaystackPaymentAdapter", () => {
  const adapter = createPaystackPaymentAdapter();

  it("returns simulated redirect client payload without outbound HTTP", async () => {
    const result = await adapter.initializePayment({
      amountMinor: 250000,
      currencyCode: "NGN",
      providerReference: "paystack_xyz",
      idempotencyKey: "k1",
      metadata: { checkoutMode: "redirect" },
    });
    expect(result.clientPayload.mode).toBe("simulated");
    expect(result.clientPayload.authorizationUrl).toContain("simulated");
  });

  it("rejects pos_push checkout mode", async () => {
    await expect(
      adapter.initializePayment({
        amountMinor: 100,
        currencyCode: "NGN",
        providerReference: "paystack_xyz",
        idempotencyKey: "k2",
        metadata: { checkoutMode: "pos_push" },
      }),
    ).rejects.toThrow(/does not support checkout mode/);
  });

  it("normalizes charge.success style payload", () => {
    const event = adapter.normalizeWebhookEvent({
      event: "charge.success",
      id: 12345,
      data: { reference: "paystack_ref", amount: 5000, currency: "NGN" },
    });
    expect(event?.normalizedStatus).toBe("succeeded");
    expect(event?.providerReference).toBe("paystack_ref");
  });

  it("rejects legacy mock header when secret unset and mock mode off", () => {
    expect(adapter.verifyWebhook({ "x-paystack-mock-signature": "test" }, "{}")).toBe(false);
  });

  it("declares supported capabilities", () => {
    expect(adapter.supportsCapability?.("online_redirect_checkout")).toBe(true);
    expect(adapter.supportsCapability?.("pos_push")).toBe(false);
  });

  it("returns inconclusive verification when outbound disabled", async () => {
    const result = await adapter.verifyTransaction!({
      providerReference: "ref",
      expectedAmountMinor: 100,
      expectedCurrencyCode: "NGN",
    });
    expect(result.outcome).toBe("inconclusive");
  });

  it("verifies HMAC when secret configured", () => {
    const secret = "sk_test_example";
    const body = '{"event":"charge.success"}';
    const signature = createHmac("sha512", secret).update(body, "utf8").digest("hex");
    const prev = process.env.PAYSTACK_WEBHOOK_SECRET;
    process.env.PAYSTACK_WEBHOOK_SECRET = secret;
    try {
      expect(adapter.verifyWebhook({ "x-paystack-signature": signature }, body)).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
      else process.env.PAYSTACK_WEBHOOK_SECRET = prev;
    }
  });
});