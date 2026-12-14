import { commerceOrderTransitionAllowed } from "@bomi/contracts";

describe("commerce order lifecycle", () => {
  it("allows only declared transitions", () => {
    expect(commerceOrderTransitionAllowed("pending", "confirmed")).toBe(true);
    expect(commerceOrderTransitionAllowed("pending", "completed")).toBe(false);
    expect(commerceOrderTransitionAllowed("confirmed", "preparing")).toBe(true);
    expect(commerceOrderTransitionAllowed("preparing", "ready")).toBe(true);
    expect(commerceOrderTransitionAllowed("ready", "out_for_delivery")).toBe(true);
    expect(commerceOrderTransitionAllowed("ready", "completed")).toBe(true);
    expect(commerceOrderTransitionAllowed("out_for_delivery", "completed")).toBe(true);
    expect(commerceOrderTransitionAllowed("completed", "pending")).toBe(false);
    expect(commerceOrderTransitionAllowed("cancelled", "confirmed")).toBe(false);
    expect(commerceOrderTransitionAllowed("rejected", "confirmed")).toBe(false);
  });
});
