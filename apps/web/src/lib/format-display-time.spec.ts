import { BUSINESS_TIME_DISPLAY, formatDateTimeWithDisplay } from "./format";

describe("formatDateTimeWithDisplay", () => {
  it("uses Nigeria fallback when tenant display is unavailable", () => {
    const formatted = formatDateTimeWithDisplay("2026-01-15T12:00:00.000Z");
    expect(formatted).toContain(BUSINESS_TIME_DISPLAY.label);
    expect(formatted).toMatch(/15 Jan 2026/);
  });

  it("returns raw input for invalid dates without throwing", () => {
    expect(formatDateTimeWithDisplay("not-a-date")).toBe("not-a-date");
    expect(formatDateTimeWithDisplay(null)).toBe("–");
  });
});