import { PaymentProviderConfigurationError } from "./payment-provider-errors";
import { parsePaystackVerifyPayload } from "./paystack-verification";
import type { PaymentInitializeInput, PaymentInitializeResult } from "./payment-types";
import type { TransactionVerificationInput, TransactionVerificationResult } from "./payment-types";
import { paystackSecretKey } from "./payment-env";
import {
  assertPaystackNetworkOutboundAllowed,
  assertPaystackUrlAllowed,
  classifyPaystackSecretKey,
} from "./paystack-sandbox-guard";

const PAYSTACK_API_BASE = "https://api.paystack.co";
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;

export type PaystackHttpResponse = { status: number; text: string };

export type PaystackHttpClient = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<PaystackHttpResponse>;

let paystackHttpClientOverride: PaystackHttpClient | null = null;

export function setPaystackHttpClientForTests(client: PaystackHttpClient | null): void {
  paystackHttpClientOverride = client;
}

async function paystackFetch(
  path: string,
  init: { method: string; body?: unknown; retryOnGet?: boolean },
): Promise<PaystackHttpResponse> {
  const secret = paystackSecretKey();
  if (!secret) {
    throw new PaymentProviderConfigurationError("Paystack secret key is not configured.");
  }
  const client = paystackHttpClientOverride ?? defaultFetch;
  if (!paystackHttpClientOverride) {
    assertPaystackNetworkOutboundAllowed();
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
  const body = init.body !== undefined ? JSON.stringify(init.body) : undefined;
  const url = `${PAYSTACK_API_BASE}${path}`;
  assertPaystackUrlAllowed(url);
  let lastError: unknown;
  const attempts = init.method === "GET" && init.retryOnGet ? MAX_RETRIES + 1 : 1;
  for (let i = 0; i < attempts; i += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
      const res = await client(url, { method: init.method, headers, body, signal: controller.signal });
      if (
        init.retryOnGet &&
        i < attempts - 1 &&
        (res.status === 502 || res.status === 503 || res.status === 504)
      ) {
        continue;
      }
      return res;
    } catch (error) {
      lastError = error;
      if (!init.retryOnGet || i >= attempts - 1) break;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new PaymentProviderConfigurationError(
    lastError instanceof Error ? lastError.message : "Paystack request failed.",
  );
}

async function defaultFetch(
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
): Promise<PaystackHttpResponse> {
  const res = await fetch(url, init);
  const text = await res.text();
  return { status: res.status, text };
}

export async function paystackInitializePayment(
  input: PaymentInitializeInput,
): Promise<PaymentInitializeResult> {
  const email = input.customerEmail?.trim() || "payments@bomi.invalid";
  const res = await paystackFetch("/transaction/initialize", {
    method: "POST",
    body: {
      email,
      amount: input.amountMinor,
      reference: input.providerReference,
      currency: input.currencyCode,
    },
  });
  let payload: unknown;
  try {
    payload = JSON.parse(res.text);
  } catch {
    throw new PaymentProviderConfigurationError("Paystack initialize returned invalid JSON.");
  }
  if (res.status < 200 || res.status >= 300) {
    throw new PaymentProviderConfigurationError("Paystack initialize was rejected by the provider.");
  }
  const body = payload as Record<string, unknown>;
  if (body.status !== true || !body.data || typeof body.data !== "object") {
    throw new PaymentProviderConfigurationError("Paystack initialize response was not successful.");
  }
  const data = body.data as Record<string, unknown>;
  const authorizationUrl =
    typeof data.authorization_url === "string" ? data.authorization_url : "";
  const accessCode = typeof data.access_code === "string" ? data.access_code : "";
  const reference = typeof data.reference === "string" ? data.reference : input.providerReference;
  if (!authorizationUrl) {
    throw new PaymentProviderConfigurationError("Paystack initialize missing authorization_url.");
  }
  return {
    providerReference: reference,
    status: "requires_action",
    clientPayload: {
      provider: "paystack",
      mode: classifyPaystackSecretKey(paystackSecretKey()) === "test" ? "test" : "outbound",
      checkoutMode: input.metadata?.checkoutMode ?? "redirect",
      reference,
      authorizationUrl,
      accessCode,
      amountMinor: input.amountMinor,
      currencyCode: input.currencyCode,
    },
  };
}

export async function paystackVerifyTransaction(
  input: TransactionVerificationInput,
): Promise<TransactionVerificationResult> {
  const res = await paystackFetch(
    `/transaction/verify/${encodeURIComponent(input.providerReference)}`,
    { method: "GET", retryOnGet: true },
  );
  let payload: unknown;
  try {
    payload = JSON.parse(res.text);
  } catch {
    return { outcome: "inconclusive", investigationHint: "paystack_verify_invalid_json" };
  }
  if (res.status < 200 || res.status >= 300) {
    return { outcome: "inconclusive", investigationHint: `paystack_verify_http_${res.status}` };
  }
  return parsePaystackVerifyPayload(payload, input);
}