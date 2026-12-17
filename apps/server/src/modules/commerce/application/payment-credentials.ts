/** Server-side provider credential resolution and redaction (never log resolved values). */

import type { CommercePaymentProviderKey } from "@bomi/contracts";
import {
  moniepointWebhookSecret,
  paystackSecretKey,
  paystackWebhookSecret,
} from "./payment-env";

export type ProviderCredentialSlot =
  | "api_secret"
  | "webhook_secret"
  | "subscription_secret";

export interface ProviderCredentialStatus {
  provider: CommercePaymentProviderKey;
  outboundReady: boolean;
  webhookReady: boolean;
  missing: ProviderCredentialSlot[];
}

export function resolveProviderCredentialStatus(
  provider: CommercePaymentProviderKey,
): ProviderCredentialStatus {
  const missing: ProviderCredentialSlot[] = [];
  switch (provider) {
    case "mock":
      return { provider, outboundReady: true, webhookReady: true, missing: [] };
    case "paystack": {
      if (!paystackSecretKey()) missing.push("api_secret");
      if (!paystackWebhookSecret()) missing.push("webhook_secret");
      return {
        provider,
        outboundReady: !missing.includes("api_secret"),
        webhookReady: !missing.includes("webhook_secret"),
        missing,
      };
    }
    case "moniepoint": {
      if (!moniepointWebhookSecret()) missing.push("subscription_secret");
      return {
        provider,
        outboundReady: false,
        webhookReady: !missing.includes("subscription_secret"),
        missing,
      };
    }
    default:
      return {
        provider,
        outboundReady: false,
        webhookReady: false,
        missing: ["api_secret", "webhook_secret"],
      };
  }
}