import {
  CANONICAL_POSTING_TEMPLATES,
  formRequiresCanonicalPosting,
} from "../apps/server/src/modules/forms/application/canonical-posting/constants";

describe("canonical posting templates", () => {
  it("includes financial phase-1 templates except daily_expense", () => {
    expect(formRequiresCanonicalPosting("purchase_order")).toBe(true);
    expect(formRequiresCanonicalPosting("daily_expense")).toBe(false);
    expect(CANONICAL_POSTING_TEMPLATES.has("petty_cash")).toBe(true);
  });
});