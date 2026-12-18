import {
  FULFILMENT_ADVANCE_STATUSES,
  isCashOnDeliveryMethod,
  isPrepaidCommercePaymentMethod,
} from "./payment-policy";

describe("payment-int01 policy helpers", () => {
  it("classifies prepaid fulfilment methods", () => {
    expect(isPrepaidCommercePaymentMethod("online_prepaid")).toBe(true);
    expect(isPrepaidCommercePaymentMethod("pos_prepaid")).toBe(true);
    expect(isPrepaidCommercePaymentMethod("cash_on_delivery")).toBe(false);
  });

  it("recognises COD methods", () => {
    expect(isCashOnDeliveryMethod("cash_on_collection")).toBe(true);
    expect(isCashOnDeliveryMethod("online_prepaid")).toBe(false);
  });

  it("defines fulfilment advance statuses", () => {
    expect(FULFILMENT_ADVANCE_STATUSES.has("confirmed")).toBe(true);
    expect(FULFILMENT_ADVANCE_STATUSES.has("pending")).toBe(false);
  });
});