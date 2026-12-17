import { parsePaystackVerifyPayload } from "./paystack-verification";

describe("parsePaystackVerifyPayload", () => {
  const input = {
    providerReference: "ref_abc",
    expectedAmountMinor: 42000,
    expectedCurrencyCode: "NGN",
  };

  it("verifies successful transaction with matching amount", () => {
    const result = parsePaystackVerifyPayload(
      {
        status: true,
        data: {
          id: 99,
          reference: "ref_abc",
          amount: 42000,
          currency: "NGN",
          status: "success",
        },
      },
      input,
    );
    expect(result.outcome).toBe("verified");
    expect(result.normalizedEvent?.normalizedStatus).toBe("succeeded");
  });

  it("rejects amount mismatch", () => {
    const result = parsePaystackVerifyPayload(
      { data: { reference: "ref_abc", amount: 1, currency: "NGN", status: "success" } },
      input,
    );
    expect(result.outcome).toBe("amount_mismatch");
  });

  it("returns pending for processing status", () => {
    const result = parsePaystackVerifyPayload(
      { data: { reference: "ref_abc", amount: 42000, currency: "NGN", status: "pending" } },
      input,
    );
    expect(result.outcome).toBe("pending");
  });
});