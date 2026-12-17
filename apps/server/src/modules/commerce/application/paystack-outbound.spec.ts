import {
  paystackInitializePayment,
  paystackVerifyTransaction,
  setPaystackHttpClientForTests,
} from "./paystack-outbound";

describe("paystack outbound (mock HTTP)", () => {
  const oldEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...oldEnv };
    setPaystackHttpClientForTests(null);
  });

  beforeEach(() => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_outbound";
  });

  it("initializes payment from mocked provider response", async () => {
    setPaystackHttpClientForTests(async (_url, init) => {
      expect(init.method).toBe("POST");
      return {
        status: 200,
        text: JSON.stringify({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/x",
            access_code: "code_1",
            reference: "bomiref_1",
          },
        }),
      };
    });
    const result = await paystackInitializePayment({
      amountMinor: 50000,
      currencyCode: "NGN",
      providerReference: "bomiref_1",
      idempotencyKey: "idem-1",
      customerEmail: "p@test.com",
    });
    expect(result.clientPayload.mode).toBe("test");
    expect(result.clientPayload.authorizationUrl).toContain("checkout.paystack.com");
  });

  it("blocks real fetch without sandbox execution authorization", async () => {
    setPaystackHttpClientForTests(null);
    process.env.PAYMENT_ADAPTERS_OUTBOUND_ENABLED = "1";
    process.env.PAYSTACK_SECRET_KEY = "sk_test_blocked";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "run_test_01";
    delete process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED;
    delete process.env.PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT;
    await expect(
      paystackInitializePayment({
        amountMinor: 100,
        currencyCode: "NGN",
        providerReference: "ref_block",
        idempotencyKey: "k",
      }),
    ).rejects.toThrow(/EXECUTION_AUTHORIZED/);
    setPaystackHttpClientForTests(async () => ({ status: 200, text: "{}" }));
  });

  it("verifies transaction via mocked verify payload", async () => {
    setPaystackHttpClientForTests(async () => ({
      status: 200,
      text: JSON.stringify({
        status: true,
        data: {
          id: 1,
          reference: "ref_v",
          amount: 42000,
          currency: "NGN",
          status: "success",
        },
      }),
    }));
    const result = await paystackVerifyTransaction({
      providerReference: "ref_v",
      expectedAmountMinor: 42000,
      expectedCurrencyCode: "NGN",
    });
    expect(result.outcome).toBe("verified");
  });
});