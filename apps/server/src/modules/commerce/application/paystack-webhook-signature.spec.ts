import { createHmac } from "node:crypto";
import {
  verifyPaystackLegacySignature,
  verifyPaystackSignatureV1,
  verifyPaystackWebhook,
} from "./paystack-webhook-signature";

describe("paystack webhook signatures", () => {
  const rawBody = '{"event":"charge.success","data":{"reference":"r1"}}';
  const whsec = "whsec_test_abcdef";
  const legacySecret = "sk_test_legacy";
  const now = 1_700_000_000;

  it("verifies Paystack-Signature v1", () => {
    const bodyBuf = Buffer.from(rawBody, "utf8");
    const hex = createHmac("sha512", whsec).update(`${now}.`).update(bodyBuf).digest("hex");
    const header = `t=${now},v1=whk_abc:${hex}`;
    expect(verifyPaystackSignatureV1(rawBody, header, [whsec], now)).toBe(true);
  });

  it("rejects stale Paystack-Signature timestamp", () => {
    const bodyBuf = Buffer.from(rawBody, "utf8");
    const hex = createHmac("sha512", whsec).update(`${now}.`).update(bodyBuf).digest("hex");
    const header = `t=${now},v1=whk_abc:${hex}`;
    expect(verifyPaystackSignatureV1(rawBody, header, [whsec], now + 400)).toBe(false);
  });

  it("verifies legacy x-paystack-signature", () => {
    const sig = createHmac("sha512", legacySecret).update(rawBody, "utf8").digest("hex");
    expect(verifyPaystackLegacySignature(rawBody, sig, legacySecret)).toBe(true);
  });

  it("does not downgrade when v1 header is present but invalid", () => {
    const legacySig = createHmac("sha512", legacySecret).update(rawBody, "utf8").digest("hex");
    const wrongV1 = `${"a".repeat(128)}`;
    expect(
      verifyPaystackWebhook({
        headers: {
          "paystack-signature": `t=${now},v1=whk_x:${wrongV1}`,
          "x-paystack-signature": legacySig,
        },
        rawBody,
        signingSecrets: [whsec],
        legacySecret,
        nowSeconds: now,
      }),
    ).toBe(false);
  });

  it("accepts legacy when v1 header absent", () => {
    const legacySig = createHmac("sha512", legacySecret).update(rawBody, "utf8").digest("hex");
    expect(
      verifyPaystackWebhook({
        headers: { "x-paystack-signature": legacySig },
        rawBody,
        signingSecrets: [],
        legacySecret,
      }),
    ).toBe(true);
  });
});