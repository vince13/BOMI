import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  decryptPaymentSecret,
  type EncryptedPaymentSecret,
} from "../../../infrastructure/payments/payment-credential-crypto";
import {
  moniepointWebhookSecret,
  paystackLegacyWebhookSecret,
  paystackWebhookSigningSecrets,
} from "./payment-env";
import { verifyMoniepointPosWebhook } from "./moniepoint-webhook-security";
import { verifyPaystackWebhook } from "./paystack-webhook-signature";
import { isExplicitMockWebhook } from "./payment-webhook-security";
import type { CommercePaymentProviderKey } from "@bomi/contracts";

type WebhookSlot = "webhook_secret" | "subscription_secret";

function slotForProvider(provider: string): WebhookSlot {
  return provider === "moniepoint" ? "subscription_secret" : "webhook_secret";
}

function parseEncryptedRow(payload: unknown): EncryptedPaymentSecret | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  if (
    typeof p.ciphertext !== "string" ||
    typeof p.iv !== "string" ||
    typeof p.tag !== "string" ||
    typeof p.keyVersion !== "number"
  ) {
    return null;
  }
  return {
    ciphertext: p.ciphertext,
    iv: p.iv,
    tag: p.tag,
    keyVersion: p.keyVersion,
  };
}

async function loadConnectionWebhookSecrets(
  client: SessionQueryClient,
  connectionId: string,
  provider: string,
): Promise<string[]> {
  const slot = slotForProvider(provider);
  const row = await client.query<{ payloads: unknown }>(
    `SELECT bomi.commerce_payment_webhook_secret_payloads($1::uuid, $2::text) AS payloads`,
    [connectionId, slot],
  );
  const payloads = row.rows[0]?.payloads;
  if (!Array.isArray(payloads)) return [];
  const secrets: string[] = [];
  for (const entry of payloads) {
    if (!entry || typeof entry !== "object") continue;
    const encrypted = parseEncryptedRow((entry as Record<string, unknown>).encryptedPayload);
    if (!encrypted) continue;
    try {
      secrets.push(decryptPaymentSecret(encrypted));
    } catch {
      /* skip undecryptable rows */
    }
  }
  return secrets;
}

export async function verifyPaymentProviderWebhook(
  client: SessionQueryClient,
  providerKey: CommercePaymentProviderKey | string,
  headers: Record<string, string | undefined>,
  rawBody: string,
  parsedBody: unknown,
  providerReference: string | null,
): Promise<boolean> {
  if (providerKey === "mock") {
    return isExplicitMockWebhook(headers);
  }

  let connectionId: string | null = null;
  if (providerReference) {
    const resolved = await client.query<{ connection_id: string | null }>(
      `SELECT connection_id
         FROM bomi.commerce_payment_webhook_resolve_intent($1::text, $2::text)
        LIMIT 1`,
      [providerKey, providerReference],
    );
    connectionId = resolved.rows[0]?.connection_id ?? null;
  }

  if (connectionId) {
    const secrets = await loadConnectionWebhookSecrets(client, connectionId, providerKey);
    if (providerKey === "paystack" && secrets.length) {
      return verifyPaystackWebhook({
        headers,
        rawBody,
        signingSecrets: secrets,
        legacySecret: secrets[0] ?? null,
      });
    }
    if (providerKey === "moniepoint") {
      /* Production Moniepoint verification remains fail-closed (OD-MONIE-02). */
      return verifyMoniepointPosWebhook(headers, rawBody);
    }
  }

  if (providerKey === "paystack") {
    return verifyPaystackWebhook({
      headers,
      rawBody,
      signingSecrets: paystackWebhookSigningSecrets(),
      legacySecret: paystackLegacyWebhookSecret(),
    });
  }
  if (providerKey === "moniepoint") {
    if (!moniepointWebhookSecret()) return false;
    return verifyMoniepointPosWebhook(headers, rawBody);
  }

  return false;
}