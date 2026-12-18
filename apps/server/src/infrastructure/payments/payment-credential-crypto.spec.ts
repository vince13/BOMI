import {
  decryptPaymentSecret,
  encryptPaymentSecret,
  PaymentCredentialKeyNotConfiguredError,
  PaymentCredentialKeyVersionError,
  readPaymentCredentialKey,
} from "./payment-credential-crypto";

describe("payment-credential-crypto", () => {
  const old = { ...process.env };

  afterEach(() => {
    process.env = { ...old };
  });

  it("encrypts and decrypts with the active key version", () => {
    process.env.PAYMENT_CREDENTIAL_KEY = "a".repeat(64);
    process.env.PAYMENT_CREDENTIAL_KEY_VERSION = "1";
    const encrypted = encryptPaymentSecret("whsec_roundtrip");
    expect(decryptPaymentSecret(encrypted)).toBe("whsec_roundtrip");
  });

  it("fails closed on missing keys", () => {
    delete process.env.PAYMENT_CREDENTIAL_KEY;
    delete process.env.PAYMENT_CREDENTIAL_KEYS;
    expect(() => readPaymentCredentialKey()).toThrow(PaymentCredentialKeyNotConfiguredError);
  });

  it("fails closed on unknown key version", () => {
    process.env.PAYMENT_CREDENTIAL_KEYS = JSON.stringify({ 1: "a".repeat(64) });
    process.env.PAYMENT_CREDENTIAL_KEY_VERSION = "1";
    const encrypted = encryptPaymentSecret("secret");
    expect(() => decryptPaymentSecret({ ...encrypted, keyVersion: 99 })).toThrow(
      PaymentCredentialKeyVersionError,
    );
  });
});