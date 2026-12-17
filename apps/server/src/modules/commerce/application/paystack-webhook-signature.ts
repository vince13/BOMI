import { createHmac, timingSafeEqual } from "node:crypto";

export const PAYSTACK_SIGNATURE_TOLERANCE_SECONDS = 300;

export type PaystackWebhookVerifyInput = {
  headers: Record<string, string | undefined>;
  rawBody: string;
  signingSecrets: string[];
  legacySecret: string | null;
  nowSeconds?: number;
};

function headerValue(headers: Record<string, string | undefined>, name: string): string | undefined {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === "string") return value;
  }
  return undefined;
}

/** Paystack-Signature: t=unix,v1=whk_id:hex (official docs, Dec 2025). */
export function verifyPaystackSignatureV1(
  rawBody: string,
  header: string,
  signingSecrets: string[],
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!signingSecrets.length || typeof header !== "string") return false;

  let t: number | null = null;
  const entries: { hex: string }[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") {
      if (t !== null || !/^[0-9]+$/.test(value)) return false;
      t = Number(value);
    } else if (key === "v1") {
      const colon = value.indexOf(":");
      if (colon > 0) entries.push({ hex: value.slice(colon + 1) });
    }
  }
  if (t === null || entries.length === 0) return false;
  if (Math.abs(nowSeconds - t) > PAYSTACK_SIGNATURE_TOLERANCE_SECONDS) return false;

  const bodyBuf = Buffer.from(rawBody, "utf8");
  for (const secret of signingSecrets) {
    const expected = createHmac("sha512", secret).update(`${t}.`).update(bodyBuf).digest();
    for (const { hex } of entries) {
      if (!/^[0-9a-f]{128}$/i.test(hex)) continue;
      try {
        const provided = Buffer.from(hex, "hex");
        if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
          return true;
        }
      } catch {
        /* continue */
      }
    }
  }
  return false;
}

/** Legacy X-Paystack-Signature: HMAC-SHA512(secret key, raw body) hex. */
export function verifyPaystackLegacySignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  if (!secret || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const digest = createHmac("sha512", secret).update(rawBody, "utf8").digest("hex");
  try {
    return timingSafeEqual(Buffer.from(digest, "hex"), Buffer.from(signature, "hex"));
  } catch {
    return false;
  }
}

/**
 * Verify Paystack webhook: prefer Paystack-Signature when present (no legacy downgrade on failure).
 */
export function verifyPaystackWebhook(input: PaystackWebhookVerifyInput): boolean {
  const v1Header = headerValue(input.headers, "paystack-signature");
  const legacyHeader = headerValue(input.headers, "x-paystack-signature");
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (v1Header) {
    if (!input.signingSecrets.length) return false;
    return verifyPaystackSignatureV1(input.rawBody, v1Header, input.signingSecrets, now);
  }
  if (legacyHeader && input.legacySecret) {
    return verifyPaystackLegacySignature(input.rawBody, legacyHeader, input.legacySecret);
  }
  return false;
}