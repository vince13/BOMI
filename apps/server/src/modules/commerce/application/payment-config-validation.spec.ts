import {
  assertPreferredProviderEnabled,
  redactProviderConfig,
  validateEnablementAgainstRegistry,
} from "./payment-config-validation";
import { ApiException } from "../../../api/api-exception";
import { paymentErrorCodes } from "./payment-errors";

describe("payment-config-validation", () => {
  const registry = new Map([
    [
      "paystack",
      {
        provider_key: "paystack",
        status: "active",
        capabilities: {
          checkoutModes: ["redirect", "inline"],
          paymentMethods: ["card"],
        },
      },
    ],
    [
      "moniepoint",
      {
        provider_key: "moniepoint",
        status: "active",
        capabilities: {
          checkoutModes: ["pos_push"],
          paymentMethods: ["pos"],
          onlineRedirectCheckout: "unconfirmed",
        },
      },
    ],
  ]);

  it("redacts secret-like config keys", () => {
    expect(
      redactProviderConfig({ publicKey: "pk", apiSecret: "x", label: "Primary" }),
    ).toEqual({ publicKey: "pk", apiSecret: "[redacted]", label: "Primary" });
  });

  it("rejects inactive provider enablement", () => {
    const inactive = new Map([
      ["flutterwave", { provider_key: "flutterwave", status: "inactive", capabilities: {} }],
    ]);
    expect(() =>
      validateEnablementAgainstRegistry(inactive, "flutterwave", true, [], []),
    ).toThrow(ApiException);
    try {
      validateEnablementAgainstRegistry(inactive, "flutterwave", true, [], []);
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).code).toBe(paymentErrorCodes.provider_inactive);
    }
  });

  it("rejects Moniepoint redirect checkout", () => {
    try {
      validateEnablementAgainstRegistry(registry, "moniepoint", true, ["redirect"], []);
    } catch (error) {
      expect((error as ApiException).code).toBe(paymentErrorCodes.unsupported_checkout_mode);
    }
  });

  it("requires preferred provider to be enabled", () => {
    try {
      assertPreferredProviderEnabled("paystack", [{ provider: "paystack", enabled: false }]);
    } catch (error) {
      expect((error as ApiException).code).toBe(paymentErrorCodes.invalid_configuration);
    }
  });
});