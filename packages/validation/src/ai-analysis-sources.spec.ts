import {
  AI_ANALYSIS_SOURCE_MODULES,
  AI_ANALYSIS_SOURCE_TYPES,
  findAiAnalysisSourceType,
} from "./ai-analysis-sources";

describe("AI analysis source catalogue", () => {
  it("covers every module accepted by the AI citation contract with unique source ids", () => {
    expect(AI_ANALYSIS_SOURCE_TYPES).toHaveLength(34);
    const ids = new Set(AI_ANALYSIS_SOURCE_TYPES.map((entry) => entry.id));
    expect(ids.size).toBe(AI_ANALYSIS_SOURCE_TYPES.length);
    for (const module of AI_ANALYSIS_SOURCE_MODULES) {
      expect(AI_ANALYSIS_SOURCE_TYPES.some((entry) => entry.sourceModule === module)).toBe(true);
    }
  });

  it("uses human-readable labels and help for every source kind", () => {
    for (const entry of AI_ANALYSIS_SOURCE_TYPES) {
      expect(entry.id).toBe(`${entry.sourceModule}:${entry.sourceKind}`);
      expect(entry.moduleLabel.trim()).not.toBe("");
      expect(entry.typeLabel.trim()).not.toBe("");
      expect(entry.typeLabel).not.toContain("_");
      expect(entry.recordLabel.trim()).not.toBe("");
      expect(entry.help.trim().length).toBeGreaterThan(10);
    }
  });

  it("looks up a source type by module and kind only", () => {
    expect(findAiAnalysisSourceType("finance", "finance_invoice")?.typeLabel).toBe("Invoice");
    expect(findAiAnalysisSourceType("audit", "audit_event")?.typeLabel).toBe("Audit event");
    expect(findAiAnalysisSourceType("finance", "audit_event")).toBeUndefined();
  });
});
