import {
  clampToWordLimit,
  formatFormAmount,
  parseFormAmountInput,
  wordCount,
} from "../../apps/web/src/lib/form-display";

describe("form display helpers", () => {
  it("formats amounts for reading", () => {
    expect(formatFormAmount(5000)).toBe("5,000.00");
    expect(formatFormAmount("12500.5", "NGN")).toContain("12,500.50");
  });

  it("parses grouped money input", () => {
    expect(parseFormAmountInput("5,000")).toBe("5000");
    expect(parseFormAmountInput("5,000.50")).toBe("5000.5");
  });

  it("limits description word count", () => {
    const long = "one two three four five six seven eight nine ten eleven";
    expect(wordCount(long)).toBe(11);
    expect(clampToWordLimit(`${long} twelve`, 10)).toBe(
      "one two three four five six seven eight nine ten",
    );
  });
});