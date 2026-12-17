import { resolveProviderCredentialStatus } from "./payment-credentials";

describe("resolveProviderCredentialStatus", () => {
  const old = { ...process.env };

  afterEach(() => {
    process.env = { ...old };
  });

  it("mock is always ready", () => {
    expect(resolveProviderCredentialStatus("mock").webhookReady).toBe(true);
  });

  it("paystack missing secrets", () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    delete process.env.PAYSTACK_WEBHOOK_SECRET;
    delete process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET;
    const s = resolveProviderCredentialStatus("paystack");
    expect(s.webhookReady).toBe(false);
    expect(s.missing).toContain("api_secret");
    expect(s.missing).toContain("webhook_secret");
  });

  it("paystack webhook ready with whsec only", () => {
    process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET = "whsec_test_only";
    const s = resolveProviderCredentialStatus("paystack");
    expect(s.webhookReady).toBe(true);
  });

  it("never exposes secret values in status object", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_abc";
    const s = resolveProviderCredentialStatus("paystack");
    expect(JSON.stringify(s)).not.toContain("sk_test");
  });
});