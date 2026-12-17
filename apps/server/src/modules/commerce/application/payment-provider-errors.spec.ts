import {
  PaymentProviderUnsupportedError,
  classifyProviderError,
} from "./payment-provider-errors";

describe("classifyProviderError", () => {
  it("maps unsupported adapter errors", () => {
    expect(classifyProviderError(new PaymentProviderUnsupportedError("nope"))).toBe("unsupported");
  });

  it("maps signature failures to authentication", () => {
    expect(classifyProviderError(new Error("invalid signature"))).toBe("authentication");
  });
});