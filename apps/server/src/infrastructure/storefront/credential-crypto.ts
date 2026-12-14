import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const STOREFRONT_SIGNATURE_WINDOW_SECONDS = 300;

export class StorefrontCredentialKeyNotConfiguredError extends Error {
  constructor() {
    super("Storefront credential encryption key is not configured.");
    this.name = "StorefrontCredentialKeyNotConfiguredError";
  }
}

export class StorefrontCredentialKeyVersionError extends Error {
  constructor() {
    super("Storefront credential encryption key version is not available.");
    this.name = "StorefrontCredentialKeyVersionError";
  }
}

export interface EncryptedSigningSecret {
  ciphertext: string;
  iv: string;
  tag: string;
  keyVersion: number;
}

export function readCredentialKey(): { key: Buffer; version: number } {
  const raw = process.env.STOREFRONT_CREDENTIAL_KEY?.trim();
  if (!raw) {
    throw new StorefrontCredentialKeyNotConfiguredError();
  }
  let key: Buffer;
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }
  if (key.length !== 32) {
    throw new StorefrontCredentialKeyNotConfiguredError();
  }
  const versionValue = process.env.STOREFRONT_CREDENTIAL_KEY_VERSION?.trim();
  const version = versionValue ? Number.parseInt(versionValue, 10) : 1;
  return { key, version: Number.isFinite(version) && version > 0 ? version : 1 };
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function hashToken(token: string): string {
  return hashSecret(token);
}

export function generateSigningSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function generateCredentialKeyPrefix(): string {
  return `sf_${randomBytes(8).toString("hex")}`;
}

export function generateGuestAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function generateOrderReference(): string {
  return `ORD-${randomBytes(6).toString("hex").toUpperCase()}`;
}

export function encryptSigningSecret(secret: string): EncryptedSigningSecret {
  const { key, version } = readCredentialKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    keyVersion: version,
  };
}

export function decryptSigningSecret(value: EncryptedSigningSecret): string {
  const { key, version } = readCredentialKey();
  if (value.keyVersion !== version) {
    throw new StorefrontCredentialKeyVersionError();
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(value.iv, "base64"));
  decipher.setAuthTag(Buffer.from(value.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

/** Deterministic JSON used by both the BFF and the server for request signing. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? JSON.stringify(value) : "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return "null";
}

export interface CanonicalRequestInput {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  body: unknown;
}

function canonicalPayload(body: unknown): unknown {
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

export function canonicalRequest(input: CanonicalRequestInput): string {
  const bodyHash = createHash("sha256")
    .update(canonicalJson(canonicalPayload(input.body)), "utf8")
    .digest("hex");
  return [input.method.toUpperCase(), input.path, input.timestamp, input.nonce, bodyHash].join(
    "\n",
  );
}

export function signRequest(secret: string, canonical: string): string {
  return createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}

export function verifySignature(secret: string, canonical: string, signature: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = Buffer.from(signRequest(secret, canonical), "hex");
  const provided = Buffer.from(signature, "hex");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

export function constantTimeEqualHex(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) {
    return false;
  }
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isFreshTimestamp(
  timestamp: string,
  nowMs: number = Date.now(),
  windowSeconds: number = STOREFRONT_SIGNATURE_WINDOW_SECONDS,
): boolean {
  if (!/^\d{10}$/.test(timestamp)) {
    return false;
  }
  const seconds = Number.parseInt(timestamp, 10);
  return Math.abs(Math.floor(nowMs / 1000) - seconds) <= windowSeconds;
}

export function signatureUsage(): string {
  return [
    "Sign HMAC-SHA256 over: METHOD + '\\n' + path-with-query + '\\n' + 10-digit unix seconds + '\\n' + nonce + '\\n' + sha256(canonical-json-body).",
    "Send x-storefront-key, x-storefront-timestamp, x-storefront-nonce and x-storefront-signature.",
    "The plaintext secret is returned once at issue time. Never send it to browser code.",
  ].join(" ");
}
