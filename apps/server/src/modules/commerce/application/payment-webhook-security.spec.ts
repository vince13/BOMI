import { createHmac } from "node:crypto";
import { createMockPaymentAdapter } from "./payment-adapters";
import { createMoniepointPaymentAdapter } from "./moniepoint-adapter";
import { createPaystackPaymentAdapter } from "./paystack-adapter";
import {
  PAYMENT_WEBHOOK_MOCK_HEADER,
  PAYMENT_WEBHOOK_MOCK_VALUE,
  paymentWebhookMockModeEnabled,
} from "./payment-webhook-security";

describe("payment webhook security", () => {
  const mockAdapter = createMockPaymentAdapter();
  const paystack = createPaystackPaymentAdapter();
  const moniepoint = createMoniepointPaymentAdapter();
  const body = '{"event":"test"}';

  afterEach(() => {
    delete process.env.PAYMENT_WEBHOOK_MOCK_MODE;
    delete process.env.PAYSTACK_WEBHOOK_SECRET;
    delete process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET;
    delete process.env.MONIEPOINT_WEBHOOK_SECRET;
  });

  it("rejects mock adapter verification without explicit mock mode", () => {
    expect(mockAdapter.verifyWebhook({ [PAYMENT_WEBHOOK_MOCK_HEADER]: PAYMENT_WEBHOOK_MOCK_VALUE }, body)).toBe(
      false,
    );
  });

  it("accepts mock adapter only when PAYMENT_WEBHOOK_MOCK_MODE=1", () => {
    process.env.PAYMENT_WEBHOOK_MOCK_MODE = "1";
    expect(paymentWebhookMockModeEnabled()).toBe(true);
    expect(mockAdapter.verifyWebhook({ [PAYMENT_WEBHOOK_MOCK_HEADER]: PAYMENT_WEBHOOK_MOCK_VALUE }, body)).toBe(
      true,
    );
  });

  it("rejects paystack when secret missing in production mode", () => {
    expect(paystack.verifyWebhook({ "x-paystack-signature": "deadbeef" }, body)).toBe(false);
  });

  it("rejects literal test paystack header without mock mode", () => {
    expect(paystack.verifyWebhook({ "x-paystack-mock-signature": "test" }, body)).toBe(false);
  });

  it("verifies paystack HMAC when secret configured", () => {
    const secret = "sk_test_wh";
    process.env.PAYSTACK_WEBHOOK_SECRET = secret;
    const signature = createHmac("sha512", secret).update(body, "utf8").digest("hex");
    expect(paystack.verifyWebhook({ "x-paystack-signature": signature }, body)).toBe(true);
  });

  it("rejects moniepoint when secret missing", () => {
    expect(moniepoint.verifyWebhook({ "x-moniepoint-signature": "abc" }, body)).toBe(false);
  });
});