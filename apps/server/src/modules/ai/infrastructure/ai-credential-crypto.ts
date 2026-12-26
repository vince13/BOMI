import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Server-only credential encryption for AI provider secrets.
 *
 * Uses a dedicated key namespace (AI_CREDENTIAL_KEY / AI_CREDENTIAL_KEYS) so
 * provider secrets are not encrypted with payment webhook keys. Plaintext is
 * never logged, serialised into audit payloads, or returned by an API.
 *
 * AES-256-GCM additional authenticated data binds every ciphertext to the
 * tenant, provider connection, key version and format. Moving a ciphertext to a
 * different connection or tenant therefore fails authentication.
 */
export interface EncryptedAiCredential {
  ciphertext: string;
  iv: string;
  tag: string;
  keyVersion: number;
  fingerprint: string;
}

export interface AiCredentialAadContext {
  tenantId: string;
  connectionId: string;
  keyVersion?: number;
}

const CREDENTIAL_FORMAT = "aes-256-gcm";
const AAD_VERSION = "bomi.ai.credential.v1";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class AiCredentialKeyNotConfiguredError extends Error {
  constructor() {
    super("AI credential encryption key is not configured.");
    this.name = "AiCredentialKeyNotConfiguredError";
  }
}

export class AiCredentialKeyVersionError extends Error {
  constructor() {
    super("AI credential encryption key version is not available.");
    this.name = "AiCredentialKeyVersionError";
  }
}

export class AiCredentialDecryptionError extends Error {
  constructor() {
    super("AI provider credential could not be decrypted.");
    this.name = "AiCredentialDecryptionError";
  }
}

function decodeKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (!trimmed) throw new AiCredentialKeyNotConfiguredError();
  const key = /^[0-9a-f]{64}$/i.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : Buffer.from(trimmed, "base64");
  if (key.length !== 32) throw new AiCredentialKeyNotConfiguredError();
  return key;
}

function activeVersion(keys: Map<number, Buffer>, fallback: number): number {
  const configured = process.env.AI_CREDENTIAL_KEY_VERSION?.trim();
  const version = configured ? Number.parseInt(configured, 10) : fallback;
  if (!Number.isFinite(version) || version <= 0 || !keys.has(version)) {
    throw new AiCredentialKeyVersionError();
  }
  return version;
}

export function readAiCredentialKeys(): {
  keys: Map<number, Buffer>;
  activeVersion: number;
} {
  const multi = process.env.AI_CREDENTIAL_KEYS?.trim();
  if (multi) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(multi);
    } catch {
      throw new AiCredentialKeyNotConfiguredError();
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new AiCredentialKeyNotConfiguredError();
    }
    const keys = new Map<number, Buffer>();
    for (const [rawVersion, rawKey] of Object.entries(parsed as Record<string, unknown>)) {
      const version = Number.parseInt(rawVersion, 10);
      if (!Number.isFinite(version) || version <= 0 || typeof rawKey !== "string") {
        throw new AiCredentialKeyNotConfiguredError();
      }
      keys.set(version, decodeKey(rawKey));
    }
    if (keys.size === 0) throw new AiCredentialKeyNotConfiguredError();
    return { keys, activeVersion: activeVersion(keys, Math.max(...keys.keys())) };
  }
  const raw = process.env.AI_CREDENTIAL_KEY?.trim();
  if (!raw) throw new AiCredentialKeyNotConfiguredError();
  const keys = new Map([[1, decodeKey(raw)]]);
  return { keys, activeVersion: activeVersion(keys, 1) };
}

export function currentAiCredentialKeyVersion(): number {
  return readAiCredentialKeys().activeVersion;
}

function assertBinding(context: AiCredentialAadContext): void {
  if (
    !context ||
    typeof context.tenantId !== "string" ||
    typeof context.connectionId !== "string" ||
    !UUID_PATTERN.test(context.tenantId) ||
    !UUID_PATTERN.test(context.connectionId)
  ) {
    throw new AiCredentialDecryptionError();
  }
}

function credentialAad(
  context: { tenantId: string; connectionId: string },
  keyVersion: number,
): Buffer {
  assertBinding(context);
  if (!Number.isInteger(keyVersion) || keyVersion <= 0) {
    throw new AiCredentialDecryptionError();
  }
  return Buffer.from(
    [
      AAD_VERSION,
      CREDENTIAL_FORMAT,
      context.tenantId.toLowerCase(),
      context.connectionId.toLowerCase(),
      String(keyVersion),
    ].join("\u0000"),
    "utf8",
  );
}

function fingerprintKey(activeKey: Buffer): Buffer {
  const configured = process.env.AI_CREDENTIAL_FINGERPRINT_KEY?.trim();
  if (configured) return decodeKey(configured);
  return createHmac("sha256", activeKey)
    .update("bomi.ai.credential.fingerprint.key.v1", "utf8")
    .digest();
}

/**
 * Keyed, context-bound fingerprint used only for rotation reference. It is not
 * a reversible digest of the secret and cannot be compared across tenants or
 * connections. Never use an unsalted digest of a low-entropy secret here.
 */
export function hashAiCredentialFingerprint(
  secret: string,
  context: { tenantId: string; connectionId: string; keyVersion: number },
  key?: Buffer,
): string {
  assertBinding(context);
  const material =
    key ??
    (() => {
      const { keys } = readAiCredentialKeys();
      const selected = keys.get(context.keyVersion);
      if (!selected) throw new AiCredentialKeyVersionError();
      return selected;
    })();
  return createHmac("sha256", fingerprintKey(material))
    .update("bomi.ai.credential.fingerprint.v1", "utf8")
    .update("\u0000")
    .update(context.tenantId.toLowerCase(), "utf8")
    .update("\u0000")
    .update(context.connectionId.toLowerCase(), "utf8")
    .update("\u0000")
    .update(secret, "utf8")
    .digest("hex")
    .slice(0, 16);
}

export function encryptAiCredential(
  secret: string,
  context: AiCredentialAadContext,
): EncryptedAiCredential {
  if (!secret || secret.length > 8_192) {
    throw new AiCredentialKeyNotConfiguredError();
  }
  assertBinding(context);
  const { keys, activeVersion } = readAiCredentialKeys();
  const selectedVersion = context.keyVersion ?? activeVersion;
  if (!Number.isInteger(selectedVersion) || selectedVersion <= 0) {
    throw new AiCredentialKeyVersionError();
  }
  const key = keys.get(selectedVersion);
  if (!key) throw new AiCredentialKeyVersionError();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(credentialAad(context, selectedVersion));
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    keyVersion: selectedVersion,
    fingerprint: hashAiCredentialFingerprint(
      secret,
      {
        tenantId: context.tenantId,
        connectionId: context.connectionId,
        keyVersion: selectedVersion,
      },
      key,
    ),
  };
}

export function decryptAiCredential(
  value: {
    ciphertext: string;
    iv: string;
    tag: string;
    keyVersion: number;
  },
  context: { tenantId: string; connectionId: string },
): string {
  assertBinding(context);
  const { keys } = readAiCredentialKeys();
  const key = keys.get(value.keyVersion);
  if (!key) throw new AiCredentialKeyVersionError();
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(value.iv, "base64"), {
      authTagLength: 16,
    });
    decipher.setAAD(credentialAad(context, value.keyVersion));
    decipher.setAuthTag(Buffer.from(value.tag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(value.ciphertext, "base64")),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    throw new AiCredentialDecryptionError();
  }
}

/** Remove known secret-bearing fields from a value before logging or returning errors. */
export function redactAiSecretFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => redactAiSecretFields(entry)) as unknown as T;
  }
  if (typeof value !== "object" || value === null) return value;
  const output: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (/^(api_?key|authorization|secret|ciphertext|credential|token|password)$/i.test(key)) {
      output[key] = "[redacted]";
    } else {
      output[key] = redactAiSecretFields(entry);
    }
  }
  return output as T;
}
