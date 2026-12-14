import { createHash, createHmac, randomBytes } from "node:crypto";

function canonical(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return "null";
}

function canonicalBody(body: unknown): unknown {
  if (body === null || body === undefined) return null;
  if (
    typeof body === "object" &&
    !Array.isArray(body) &&
    Object.keys(body as object).length === 0
  ) {
    return null;
  }
  return body;
}

export interface SignedStorefrontRequest {
  headers: Record<string, string>;
  path: string;
  body: unknown;
}

/**
 * This is the browser-facing template's server-side BFF signer. It mirrors the
 * Storefront Commerce HMAC contract. The signing secret stays server-side.
 */
export function signStorefrontRequest(input: {
  keyPrefix: string;
  signingSecret: string;
  method: string;
  path: string;
  body?: unknown;
  timestamp?: string;
  nonce?: string;
}): SignedStorefrontRequest {
  const timestamp = input.timestamp ?? String(Math.floor(Date.now() / 1000));
  const nonce = input.nonce ?? randomBytes(16).toString("hex");
  const bodyHash = createHash("sha256")
    .update(canonical(canonicalBody(input.body)), "utf8")
    .digest("hex");
  const payload = [input.method.toUpperCase(), input.path, timestamp, nonce, bodyHash].join("\n");
  const signature = createHmac("sha256", input.signingSecret).update(payload, "utf8").digest("hex");
  return {
    path: input.path,
    body: input.body,
    headers: {
      "x-storefront-key": input.keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signature,
    },
  };
}
