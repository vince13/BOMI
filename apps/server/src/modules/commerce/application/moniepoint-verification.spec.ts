import { parseMoniepointMerchantStatusPayload } from "./moniepoint-verification";

describe("parseMoniepointMerchantStatusPayload", () => {
  const input = {
    providerReference: "ORD-REF1",
    expectedAmountMinor: 51000,
    expectedCurrencyCode: "NGN",
  };

  it("verifies SUCCESS status", () => {
    const result = parseMoniepointMerchantStatusPayload(
      {
        merchantReference: "ORD-REF1",
        requestAmount: 51000,
        processingStatus: "SUCCESS",
      },
      input,
    );
    expect(result.outcome).toBe("verified");
  });

  it("returns pending for PENDING", () => {
    const result = parseMoniepointMerchantStatusPayload(
      { merchantReference: "ORD-REF1", requestAmount: 51000, processingStatus: "PENDING" },
      input,
    );
    expect(result.outcome).toBe("pending");
  });

  it("rejects redirect capability at adapter layer separately", () => {
    const result = parseMoniepointMerchantStatusPayload(
      { merchantReference: "OTHER", requestAmount: 51000, processingStatus: "SUCCESS" },
      input,
    );
    expect(result.outcome).toBe("reference_mismatch");
  });
});