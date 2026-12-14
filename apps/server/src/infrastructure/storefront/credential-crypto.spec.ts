import {
  canonicalJson,
  canonicalRequest,
  constantTimeEqualHex,
  decryptSigningSecret,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  generateGuestAccessToken,
  generateOrderReference,
  hashSecret,
  isFreshTimestamp,
  signRequest,
  verifySignature,
} from "./credential-crypto";

const TEST_KEY = Buffer.alloc(32, 7).toString("base64");

describe("storefront credential crypto", () => {
  const originalKey = process.env.STOREFRONT_CREDENTIAL_KEY;
  const originalVersion = process.env.STOREFRONT_CREDENTIAL_KEY_VERSION;

  beforeEach(() => {
    process.env.STOREFRONT_CREDENTIAL_KEY = TEST_KEY;
    process.env.STOREFRONT_CREDENTIAL_KEY_VERSION = "1";
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.STOREFRONT_CREDENTIAL_KEY;
    else process.env.STOREFRONT_CREDENTIAL_KEY = originalKey;
    if (originalVersion === undefined) delete process.env.STOREFRONT_CREDENTIAL_KEY_VERSION;
    else process.env.STOREFRONT_CREDENTIAL_KEY_VERSION = originalVersion;
  });

  it("produces a stable canonical JSON independent of key order", () => {
    expect(canonicalJson({ b: 2, a: { d: 4, c: [3, { f: 6, e: 5 }] } })).toBe(
      '{"a":{"c":[3,{"e":5,"f":6}],"d":4},"b":2}',
    );
    expect(canonicalJson(undefined)).toBe("null");
  });

  it("verifies an HMAC signature and rejects a changed body, path or nonce", () => {
    const secret = generateGuestAccessToken();
    const canonical = canonicalRequest({
      method: "POST",
      path: "/api/v1/storefront/quotes?x=1",
      timestamp: "1765780800",
      nonce: "abcdefghijklmnop",
      body: { items: [{ variantId: "a", quantity: 1 }] },
    });
    const signature = signRequest(secret, canonical);
    expect(verifySignature(secret, canonical, signature)).toBe(true);
    expect(verifySignature(secret, canonical.replace("quotes", "orders"), signature)).toBe(false);
    const changed = canonicalRequest({
      method: "POST",
      path: "/api/v1/storefront/quotes?x=1",
      timestamp: "1765780800",
      nonce: "abcdefghijklmnop",
      body: { items: [{ variantId: "a", quantity: 2 }] },
    });
    expect(verifySignature(secret, changed, signature)).toBe(false);
  });

  it("treats an absent body and an empty JSON object as the same signed payload", () => {
    const base = {
      method: "GET",
      path: "/api/v1/storefront/catalogue",
      timestamp: "1765780800",
      nonce: "abcdefghijklmnop",
    };
    expect(canonicalRequest({ ...base, body: undefined })).toBe(
      canonicalRequest({ ...base, body: {} }),
    );
    expect(canonicalRequest({ ...base, body: null })).toBe(canonicalRequest({ ...base, body: {} }));
  });

  it("accepts only a fresh ten-digit timestamp", () => {
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);
    const seconds = Math.floor(now / 1000);
    expect(isFreshTimestamp(String(seconds), now)).toBe(true);
    expect(isFreshTimestamp(String(seconds - 301), now)).toBe(false);
    expect(isFreshTimestamp(String(seconds + 301), now)).toBe(false);
    expect(isFreshTimestamp(String(now), now)).toBe(false);
    expect(isFreshTimestamp("not-a-timestamp", now)).toBe(false);
  });

  it("encrypts the signing secret at rest and decrypts it with the configured key", () => {
    const secret = generateGuestAccessToken();
    const encrypted = encryptSigningSecret(secret);
    expect(encrypted.ciphertext).not.toContain(secret);
    expect(decryptSigningSecret(encrypted)).toBe(secret);
  });

  it("compares hashes in constant time and rejects malformed values", () => {
    const hash = hashSecret("secret");
    expect(constantTimeEqualHex(hash, hash)).toBe(true);
    expect(constantTimeEqualHex(hash, hashSecret("other"))).toBe(false);
    expect(constantTimeEqualHex("short", hash)).toBe(false);
  });

  it("generates non-predictable prefixes, tokens and references", () => {
    const prefix = generateCredentialKeyPrefix();
    expect(prefix).toMatch(/^sf_[a-f0-9]{16}$/);
    expect(generateGuestAccessToken()).not.toBe(generateGuestAccessToken());
    expect(generateOrderReference()).toMatch(/^ORD-[A-F0-9]{12}$/);
  });
});
