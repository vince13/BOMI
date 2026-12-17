import {
  getPaystackSandboxEvidence,
  precheckPaystackSandboxHarness,
  recordPaystackSandboxEvidence,
  resetPaystackSandboxEvidence,
} from "./paystack-sandbox-harness";

describe("paystack sandbox harness", () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
    resetPaystackSandboxEvidence();
  });

  it("precheck fails closed without owner execution authorization", () => {
    process.env.PAYMENT_ADAPTERS_OUTBOUND_ENABLED = "1";
    process.env.PAYSTACK_SECRET_KEY = "sk_test_harness";
    process.env.PAYSTACK_SANDBOX_MODE = "1";
    process.env.PAYSTACK_SANDBOX_RUN_ID = "harness_run_01";
    const pre = precheckPaystackSandboxHarness();
    expect(pre.ok).toBe(false);
    expect(pre.blockers.some((b) => b.includes("EXECUTION_AUTHORIZED"))).toBe(true);
  });

  it("records sanitized evidence without secrets", () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_harness";
    recordPaystackSandboxEvidence({
      runId: "harness_run_01",
      step: "initialize",
      method: "POST",
      path: "/transaction/initialize",
      status: 200,
      bodyPreview: '{"authorization":"Bearer sk_test_harness"}',
    });
    const ev = getPaystackSandboxEvidence();
    expect(ev[0].bodyPreview).not.toContain("sk_test_harness");
  });
});