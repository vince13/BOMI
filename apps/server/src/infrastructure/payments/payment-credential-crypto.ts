import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

export type EncryptedPaymentSecret = {
  ciphertext: string;
  iv: string;
  tag: string;
  keyVersion: number;
};

export class PaymentCredentialKeyNotConfiguredError extends Error {
  constructor() {
    super("Payment credential encryption key is not configured.");
    this.name = "PaymentCredentialKeyNotConfiguredError";
  }
}

export class PaymentCredentialKeyVersionError extends Error {
  constructor() {
    super("Payment credential encryption key version is not available.");
    this.name = "PaymentCredentialKeyVersionError";
  }
}

function decodeCredentialKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (!trimmed) throw new PaymentCredentialKeyNotConfiguredError();
  const key = /^[0-9a-f]{64}$/i.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : Buffer.from(trimmed, "base64");
  if (key.length !== 32) throw new PaymentCredentialKeyNotConfiguredError();
  return key;
}

function readActiveVersion(keys: Map<number, Buffer>, fallback: number): number {
  const configured = process.env.PAYMENT_CREDENTIAL_KEY_VERSION?.trim();
  const version = configured ? Number.parseInt(configured, 10) : fallback;
  if (!Number.isFinite(version) || version <= 0 || !keys.has(version)) {
    throw new PaymentCredentialKeyVersionError();
  }
  return version;
}

export function readPaymentCredentialKeys(): {
  keys: Map<number, Buffer>;
  activeVersion: number;
} {
  const multi = process.env.PAYMENT_CREDENTIAL_KEYS?.trim();
  if (multi) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(multi);
    } catch {
      throw new PaymentCredentialKeyNotConfiguredError();
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new PaymentCredentialKeyNotConfiguredError();
    }
    const keys = new Map<number, Buffer>();
    for (const [rawVersion, rawKey] of Object.entries(parsed as Record<string, unknown>)) {
      const version = Number.parseInt(rawVersion, 10);
      if (!Number.isFinite(version) || version <= 0 || typeof rawKey !== "string") {
        throw new PaymentCredentialKeyNotConfiguredError();
      }
      keys.set(version, decodeCredentialKey(rawKey));
    }
    if (keys.size === 0) throw new PaymentCredentialKeyNotConfiguredError();
    return { keys, activeVersion: readActiveVersion(keys, Math.max(...keys.keys())) };
  }
  const raw = process.env.PAYMENT_CREDENTIAL_KEY?.trim();
  if (!raw) throw new PaymentCredentialKeyNotConfiguredError();
  const key = decodeCredentialKey(raw);
  const keys = new Map([[1, key]]);
  return { keys, activeVersion: readActiveVersion(keys, 1) };
}

export function readPaymentCredentialKey(version?: number): { key: Buffer; version: number } {
  const { keys, activeVersion } = readPaymentCredentialKeys();
  const selected = version ?? activeVersion;
  const key = keys.get(selected);
  if (!key) throw new PaymentCredentialKeyVersionError();
  return { key, version: selected };
}

export function currentPaymentCredentialKeyVersion(): number {
  return readPaymentCredentialKeys().activeVersion;
}

export function generatePaymentWebhookSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function encryptPaymentSecret(secret: string, version?: number): EncryptedPaymentSecret {
  const { key, version: selectedVersion } = readPaymentCredentialKey(version);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    keyVersion: selectedVersion,
  };
}

export function decryptPaymentSecret(value: EncryptedPaymentSecret): string {
  const { key } = readPaymentCredentialKey(value.keyVersion);
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(value.iv, "base64"));
  decipher.setAuthTag(Buffer.from(value.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

export function hashPaymentSecretFingerprint(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex").slice(0, 16);
}