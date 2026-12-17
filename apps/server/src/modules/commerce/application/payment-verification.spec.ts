import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { paymentErrorCodes } from "./payment-errors";
import { verifyTransactionWithAdapter, applyVerificationToDatabase } from "./payment-verification";
import type { PaymentProviderAdapter, TransactionVerificationResult } from "./payment-types";
import { applyNormalizedProviderEvent } from "./payments";

jest.mock("./payments", () => ({
  ...jest.requireActual("./payments"),
  applyNormalizedProviderEvent: jest.fn(),
}));

const mockedApply = applyNormalizedProviderEvent as jest.MockedFunction<
  typeof applyNormalizedProviderEvent
>;

describe("payment verification", () => {
  const client = {} as SessionQueryClient;

  beforeEach(() => {
    mockedApply.mockReset();
  });

  it("returns inconclusive when adapter has no verifyTransaction", async () => {
    const adapter = { provider: "mock" } as PaymentProviderAdapter;
    const result = await verifyTransactionWithAdapter(adapter, {
      providerReference: "ref",
      expectedAmountMinor: 100,
      expectedCurrencyCode: "NGN",
    });
    expect(result.outcome).toBe("inconclusive");
  });

  it("applies verified normalized events", async () => {
    mockedApply.mockResolvedValue("applied");
    const verification: TransactionVerificationResult = {
      outcome: "verified",
      normalizedEvent: {
        provider: "paystack",
        providerEventId: "e1",
        providerReference: "ref",
        eventType: "payment_succeeded",
        normalizedStatus: "succeeded",
        amountMinor: 42000,
        currencyCode: "NGN",
        payloadDigest: "abc",
      },
    };
    const result = await applyVerificationToDatabase(client, verification);
    expect(result.applied).toBe(true);
    expect(mockedApply).toHaveBeenCalledTimes(1);
  });

  it("rejects amount mismatch without applying", async () => {
    await expect(
      applyVerificationToDatabase(client, {
        outcome: "amount_mismatch",
        normalizedEvent: {
          provider: "paystack",
          providerEventId: "e1",
          providerReference: "ref",
          eventType: "payment_succeeded",
          normalizedStatus: "succeeded",
          amountMinor: 1,
          currencyCode: "NGN",
          payloadDigest: "abc",
        },
      }),
    ).rejects.toMatchObject({ code: paymentErrorCodes.payment_state_conflict });
    expect(mockedApply).not.toHaveBeenCalled();
  });
});