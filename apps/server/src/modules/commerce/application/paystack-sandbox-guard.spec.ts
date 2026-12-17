import {
  assertPaystackNetworkOutboundAllowed,
  assertPaystackUrlAllowed,
  classifyPaystackSecretKey,
  redactPaystackEvidence,
} from "./paystack-sandbox-guard";

describe("paystack sandbox guard", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
  });

  it("classifies test vs live keys", () => {
    expect(classifyPaystackSecretKey("sk_test_abc")).toBe("test");
    expect(classifyPaystackSecretKey("sk_live_abc")).toBe("live");
    expect(classifyPaystackSecretKey("rk_test_x")).toBe("invalid");
  });

  it("rejects non-paystack hosts", () => {
    expect(() => assertPaystackUrlAllowed("https://evil.example/v1")).toThrow(/host/);
    assertPaystackUrlAllowed("https://api.paystack.co/transaction/initialize");
  });

  it("blocks network without execution authorization", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_abc123";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "run_wp5_001";
    delete process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED;
    expect(() => assertPaystackNetworkOutboundAllowed()).toThrow(/EXECUTION_AUTHORIZED/);
  });

  it("blocks network when execution window expired", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_abc123";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "run_wp6_exp";
    process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED = "1";
    process.env.PAYSTACK_SANDBOX_EXECUTION_STARTED_AT = String(1_700_000_000);
    process.env.PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT = String(1_700_000_100);
    expect(() => assertPaystackNetworkOutboundAllowed()).toThrow(/expired/);
  });

  it("allows network only inside active window with expiry set", () => {
    const now = Math.floor(Date.now() / 1000);
    process.env.PAYSTACK_SECRET_KEY = "sk_test_abc123";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "run_wp6_ok";
    process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED = "1";
    process.env.PAYSTACK_SANDBOX_EXECUTION_STARTED_AT = String(now);
    process.env.PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT = String(now + 3_600);
    expect(() => assertPaystackNetworkOutboundAllowed()).not.toThrow();
  });

  it("blocks live keys even when sandbox mode is set", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_live_abc123";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "run_wp5_001";
    process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED = "1";
    expect(() => assertPaystackNetworkOutboundAllowed()).toThrow(/Live Paystack/);
  });

  it("redacts secrets in evidence snippets", () => {
    const secret = "sk_test_supersecret";
    const out = redactPaystackEvidence(`Bearer ${secret} and ${secret}`, secret);
    expect(out).not.toContain("supersecret");
    expect(out).toContain("[REDACTED");
  });
});