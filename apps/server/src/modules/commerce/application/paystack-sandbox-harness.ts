import {
  assertPaystackNetworkOutboundAllowed,
  paystackSandboxRunId,
  redactPaystackEvidence,
  classifyPaystackSecretKey,
  paystackSandboxModeEnabled,
  paystackSandboxExecutionAuthorized,
  paystackSandboxExecutionExpiresAt,
} from "./paystack-sandbox-guard";
import { paystackSecretKey } from "./payment-env";
import { paymentAdaptersOutboundEnabled } from "./payment-env";

export type PaystackHarnessPrecheck = {
  ok: boolean;
  blockers: string[];
  runId: string | null;
};

export type PaystackSanitizedEvidence = {
  runId: string;
  step: string;
  method: string;
  path: string;
  status: number;
  bodyPreview: string;
  at: string;
};

const evidence: PaystackSanitizedEvidence[] = [];

export function resetPaystackSandboxEvidence(): void {
  evidence.length = 0;
}

export function getPaystackSandboxEvidence(): PaystackSanitizedEvidence[] {
  return [...evidence];
}

export function recordPaystackSandboxEvidence(
  entry: Omit<PaystackSanitizedEvidence, "at" | "bodyPreview"> & { bodyPreview?: string },
  rawBody?: string,
): void {
  const secret = paystackSecretKey();
  evidence.push({
    ...entry,
    bodyPreview: redactPaystackEvidence(entry.bodyPreview ?? rawBody ?? "", secret),
    at: new Date().toISOString(),
  });
}

/** Dry-run checks only — does not contact Paystack. */
export function precheckPaystackSandboxHarness(): PaystackHarnessPrecheck {
  const blockers: string[] = [];
  if (!paymentAdaptersOutboundEnabled()) blockers.push("PAYMENT_ADAPTERS_OUTBOUND_ENABLED!=1");
  if (!paystackSandboxModeEnabled()) blockers.push("PAYSTACK_SANDBOX_MODE!=1");
  if (!paystackSandboxRunId()) blockers.push("PAYSTACK_SANDBOX_RUN_ID missing/invalid");
  if (!paystackSandboxExecutionAuthorized()) {
    if (process.env.PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED !== "1") {
      blockers.push("PAYSTACK_SANDBOX_EXECUTION_AUTHORIZED!=1 (external execution not approved)");
    } else if (!paystackSandboxExecutionExpiresAt()) {
      blockers.push("PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT missing/invalid");
    } else {
      blockers.push("Paystack sandbox execution window inactive or expired");
    }
  }
  const key = paystackSecretKey();
  if (classifyPaystackSecretKey(key) !== "test") blockers.push("PAYSTACK_SECRET_KEY must be sk_test_");
  return { ok: blockers.length === 0, blockers, runId: paystackSandboxRunId() };
}

/** Called immediately before real network; throws if not fully authorized. */
export function assertPaystackHarnessMayContactProvider(): void {
  const pre = precheckPaystackSandboxHarness();
  if (!pre.ok) {
    throw new Error(`Paystack sandbox harness blocked: ${pre.blockers.join("; ")}`);
  }
  assertPaystackNetworkOutboundAllowed();
}