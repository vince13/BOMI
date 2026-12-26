import {
  AiCredentialDecryptionError,
  AiCredentialKeyNotConfiguredError,
  decryptAiCredential,
  encryptAiCredential,
  hashAiCredentialFingerprint,
  redactAiSecretFields,
} from "./ai-credential-crypto";

const KEY_1 = "11".repeat(32);
const KEY_2 = "22".repeat(32);
const SECRET = "sk-or-example-secret-value-1234567890";
const TENANT = "11111111-1111-4111-8111-111111111111";
const CONNECTION = "22222222-2222-4222-8222-222222222222";
const OTHER_CONNECTION = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "44444444-4444-4444-8444-444444444444";
const CONTEXT = { tenantId: TENANT, connectionId: CONNECTION };

describe("AI provider credential encryption", () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it("encrypts and decrypts with a dedicated 32-byte key and never embeds plaintext", () => {
    process.env.AI_CREDENTIAL_KEY = KEY_1;
    delete process.env.AI_CREDENTIAL_KEYS;
    delete process.env.AI_CREDENTIAL_KEY_VERSION;
    delete process.env.AI_CREDENTIAL_FINGERPRINT_KEY;
    const encrypted = encryptAiCredential(SECRET, CONTEXT);
    expect(encrypted.keyVersion).toBe(1);
    expect(encrypted.ciphertext).not.toContain(SECRET);
    expect(JSON.stringify(encrypted)).not.toContain(SECRET);
    expect(encrypted.fingerprint).toHaveLength(16);
    expect(encrypted.fingerprint).not.toBe(SECRET);
    expect(
      decryptAiCredential(
        {
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          tag: encrypted.tag,
          keyVersion: encrypted.keyVersion,
        },
        CONTEXT,
      ),
    ).toBe(SECRET);
  });

  it("uses a fresh IV for each encryption so rotation produces distinct ciphertext", () => {
    process.env.AI_CREDENTIAL_KEY = KEY_1;
    delete process.env.AI_CREDENTIAL_FINGERPRINT_KEY;
    const first = encryptAiCredential(SECRET, CONTEXT);
    const second = encryptAiCredential(SECRET, CONTEXT);
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.fingerprint).toBe(second.fingerprint);
  });

  it("binds ciphertext to tenant and connection via AAD context", () => {
    process.env.AI_CREDENTIAL_KEY = KEY_1;
    delete process.env.AI_CREDENTIAL_FINGERPRINT_KEY;
    const encrypted = encryptAiCredential(SECRET, CONTEXT);
    const value = {
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      tag: encrypted.tag,
      keyVersion: encrypted.keyVersion,
    };
    expect(() =>
      decryptAiCredential(value, { tenantId: OTHER_TENANT, connectionId: CONNECTION }),
    ).toThrow(AiCredentialDecryptionError);
    expect(() =>
      decryptAiCredential(value, { tenantId: TENANT, connectionId: OTHER_CONNECTION }),
    ).toThrow(AiCredentialDecryptionError);
    expect(() =>
      decryptAiCredential(value, {
        tenantId: "not-a-uuid",
        connectionId: CONNECTION,
      }),
    ).toThrow(AiCredentialDecryptionError);
  });

  it("uses a keyed fingerprint that differs across connections and tenants", () => {
    process.env.AI_CREDENTIAL_KEY = KEY_1;
    delete process.env.AI_CREDENTIAL_FINGERPRINT_KEY;
    const base = hashAiCredentialFingerprint(SECRET, { ...CONTEXT, keyVersion: 1 });
    expect(base).toMatch(/^[a-f0-9]{16}$/);
    expect(
      hashAiCredentialFingerprint(SECRET, {
        tenantId: TENANT,
        connectionId: OTHER_CONNECTION,
        keyVersion: 1,
      }),
    ).not.toBe(base);
    expect(
      hashAiCredentialFingerprint(SECRET, {
        tenantId: OTHER_TENANT,
        connectionId: CONNECTION,
        keyVersion: 1,
      }),
    ).not.toBe(base);
    expect(hashAiCredentialFingerprint(`${SECRET}x`, { ...CONTEXT, keyVersion: 1 })).not.toBe(base);
  });

  it("supports key-version rotation and refuses tampered ciphertext or tags", () => {
    process.env.AI_CREDENTIAL_KEYS = JSON.stringify({ "1": KEY_1, "2": KEY_2 });
    process.env.AI_CREDENTIAL_KEY_VERSION = "2";
    delete process.env.AI_CREDENTIAL_FINGERPRINT_KEY;
    const oldCipher = encryptAiCredential(SECRET, { ...CONTEXT, keyVersion: 1 });
    const newCipher = encryptAiCredential(SECRET, CONTEXT);
    expect(oldCipher.keyVersion).toBe(1);
    expect(newCipher.keyVersion).toBe(2);
    expect(
      decryptAiCredential(
        {
          ciphertext: oldCipher.ciphertext,
          iv: oldCipher.iv,
          tag: oldCipher.tag,
          keyVersion: oldCipher.keyVersion,
        },
        CONTEXT,
      ),
    ).toBe(SECRET);
    expect(
      decryptAiCredential(
        {
          ciphertext: newCipher.ciphertext,
          iv: newCipher.iv,
          tag: newCipher.tag,
          keyVersion: newCipher.keyVersion,
        },
        CONTEXT,
      ),
    ).toBe(SECRET);

    expect(() =>
      decryptAiCredential(
        {
          ciphertext: oldCipher.ciphertext,
          iv: oldCipher.iv,
          tag: Buffer.from("tampered-tag").toString("base64"),
          keyVersion: oldCipher.keyVersion,
        },
        CONTEXT,
      ),
    ).toThrow(AiCredentialDecryptionError);
  });

  it("fails closed when the key is absent, malformed, or a key version is unavailable", () => {
    delete process.env.AI_CREDENTIAL_KEY;
    delete process.env.AI_CREDENTIAL_KEYS;
    delete process.env.AI_CREDENTIAL_KEY_VERSION;
    expect(() => encryptAiCredential(SECRET, CONTEXT)).toThrow(AiCredentialKeyNotConfiguredError);

    process.env.AI_CREDENTIAL_KEY = "not-a-valid-key";
    expect(() => encryptAiCredential(SECRET, CONTEXT)).toThrow(AiCredentialKeyNotConfiguredError);

    process.env.AI_CREDENTIAL_KEYS = "[]";
    expect(() => encryptAiCredential(SECRET, CONTEXT)).toThrow(AiCredentialKeyNotConfiguredError);

    process.env.AI_CREDENTIAL_KEYS = JSON.stringify({ "1": KEY_1 });
    process.env.AI_CREDENTIAL_KEY_VERSION = "9";
    expect(() => encryptAiCredential(SECRET, CONTEXT)).toThrow();
  });

  it("redacts secret-like fields before a value can reach logs or error payloads", () => {
    const redacted = redactAiSecretFields({
      name: "Team",
      apiKey: SECRET,
      nested: { authorization: "Bearer abc", safe: "value", token: "x" },
    });
    expect(JSON.stringify(redacted)).not.toContain(SECRET);
    expect(JSON.stringify(redacted)).not.toContain("Bearer abc");
    expect((redacted as { nested: { safe: string } }).nested.safe).toBe("value");
  });
});
