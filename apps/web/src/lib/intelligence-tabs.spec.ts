import { resolveIntelligenceTab, isIntelligenceTabId } from "./intelligence-tabs";

describe("intelligence-tabs", () => {
  it("defaults to start", () => {
    expect(resolveIntelligenceTab({})).toBe("start");
  });

  it("opens ai-tasks when a module task is linked", () => {
    expect(resolveIntelligenceTab({ initialTaskKey: "finance" })).toBe("ai-tasks");
  });

  it("honours explicit tab query", () => {
    expect(resolveIntelligenceTab({ tabParam: "admin" })).toBe("admin");
    expect(isIntelligenceTabId("reference")).toBe(true);
    expect(isIntelligenceTabId("nope")).toBe(false);
  });
});