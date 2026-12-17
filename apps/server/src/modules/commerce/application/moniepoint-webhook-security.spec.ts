import { createHmac } from "node:crypto";
import { verifyMoniepointPosWebhook } from "./moniepoint-webhook-security";
import { createMoniepointPaymentAdapter } from "./moniepoint-adapter";

describe("Moniepoint POS webhook verification (WP4)", () => {
  it("remains fail-closed even with plausible HMAC headers", () => {
    const body = '{"merchantReference":"ORD-1"}';
    const fakeSig = createHmac("sha512", "subscription_secret").update(body).digest("hex");
    expect(
      verifyMoniepointPosWebhook({ "x-webhook-signature": fakeSig }, body),
    ).toBe(false);
  });

  it("adapter rejects without mock mode", () => {
    process.env.MONIEPOINT_WEBHOOK_SECRET = "configured_but_unverified";
    const adapter = createMoniepointPaymentAdapter();
    expect(adapter.verifyWebhook({ "x-webhook-signature": "abc" }, "{}")).toBe(false);
    delete process.env.MONIEPOINT_WEBHOOK_SECRET;
  });
});