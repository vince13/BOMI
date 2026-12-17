import {
  decidePaystackInitializeRetry,
  paystackInitializeRecoverySteps,
} from "./paystack-init-idempotency";

describe("paystack init idempotency", () => {
  it("allows initialize only for created intents", () => {
    expect(decidePaystackInitializeRetry("created")).toBe("allow_provider_initialize");
    expect(decidePaystackInitializeRetry("requires_action")).toBe("return_existing_intent");
    expect(decidePaystackInitializeRetry("succeeded")).toBe("return_existing_intent");
  });

  it("documents verify-first recovery", () => {
    const steps = paystackInitializeRecoverySteps("paystack_ref_1");
    expect(steps.join(" ")).toMatch(/verify/i);
    expect(steps.join(" ")).toMatch(/Do not generate a new Paystack reference/);
  });
});