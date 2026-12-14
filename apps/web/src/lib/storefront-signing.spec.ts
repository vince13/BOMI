import { signStorefrontRequest } from "./storefront-signing";
import {
  canonicalRequest,
  signRequest,
} from "../../../server/src/infrastructure/storefront/credential-crypto";

describe("storefront template BFF signing", () => {
  it("produces the same signature as the Storefront Commerce server contract", () => {
    const input = {
      keyPrefix: "sf_00000000000000aa",
      signingSecret: "test-signing-secret",
      method: "POST",
      path: "/api/v1/storefront/quotes?x=1",
      timestamp: "1765780800",
      nonce: "abcdefghijklmnop",
      body: { items: [{ variantId: "a", quantity: 2 }], fulfilment: { method: "collection" } },
    };
    const signed = signStorefrontRequest(input);
    const canonical = canonicalRequest({
      method: input.method,
      path: input.path,
      timestamp: input.timestamp,
      nonce: input.nonce,
      body: input.body,
    });
    expect(signed.headers["x-storefront-signature"]).toBe(
      signRequest(input.signingSecret, canonical),
    );
    expect(signed.headers["x-storefront-key"]).toBe(input.keyPrefix);
  });

  it("treats an empty body the same as the server", () => {
    const base = {
      keyPrefix: "sf_00000000000000aa",
      signingSecret: "test-signing-secret",
      method: "GET",
      path: "/api/v1/storefront/catalogue",
      timestamp: "1765780800",
      nonce: "abcdefghijklmnop",
    };
    const signed = signStorefrontRequest({ ...base, body: undefined });
    const canonical = canonicalRequest({
      method: base.method,
      path: base.path,
      timestamp: base.timestamp,
      nonce: base.nonce,
      body: null,
    });
    expect(signed.headers["x-storefront-signature"]).toBe(
      signRequest(base.signingSecret, canonical),
    );
  });
});
