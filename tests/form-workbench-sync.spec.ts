import {
  isServerSnapshotNewer,
  parseServerUpdatedAtMs,
  persistResponseShouldApply,
} from "../apps/web/src/lib/form-workbench-sync";
import {
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowValidationIssues,
  normalizeDailyExpenseItems,
} from "../packages/validation/src/daily-expense-breakdown";
import { normalizeDailyExpenseItems as normalizeFromPackage } from "../packages/validation/src/index";

describe("form workbench server snapshot sync", () => {
  const t0 = "2026-12-29T10:00:00.000Z";
  const t1 = "2026-12-29T11:00:00.000Z";
  const t2 = "2026-12-29T12:00:00.000Z";

  it("parses canonical ISO timestamps", () => {
    expect(parseServerUpdatedAtMs(t1)).toBe(Date.parse(t1));
    expect(parseServerUpdatedAtMs("")).toBeNull();
    expect(parseServerUpdatedAtMs(null)).toBeNull();
    expect(parseServerUpdatedAtMs("not-a-date")).toBeNull();
  });

  it("does not treat older RSC props as newer after PATCH acknowledged B", () => {
    const propA = t0;
    const acknowledgedAfterPatch = t2;
    expect(isServerSnapshotNewer(propA, acknowledgedAfterPatch)).toBe(false);
  });

  it("accepts genuinely newer incoming server props", () => {
    expect(isServerSnapshotNewer(t2, t1)).toBe(true);
    expect(isServerSnapshotNewer(t1, t1)).toBe(false);
  });

  it("simulates autosave sequence A props stale after B saved", () => {
    const initialPropAt = t0;
    let acknowledged = initialPropAt;
    const userSnapshotB = { items: [{ id: "1", description: "Rice", paid: false }] };
    const patchedAt = t2;
    acknowledged = patchedAt;
    const dirtyBecomesFalse = true;
    const stalePropAt = t0;
    const wouldOverwrite =
      dirtyBecomesFalse &&
      isServerSnapshotNewer(stalePropAt, acknowledged) &&
      JSON.stringify({ items: [] }) !== JSON.stringify(userSnapshotB);
    expect(wouldOverwrite).toBe(false);
    expect(JSON.stringify(userSnapshotB).includes("Rice")).toBe(true);
  });

  it("in-flight PATCH does not apply when user edited further", () => {
    const snapshotAtRequest = JSON.stringify({ description: "A" });
    const currentAfterTyping = JSON.stringify({ description: "AB" });
    expect(persistResponseShouldApply(currentAfterTyping, snapshotAtRequest)).toBe(false);
  });

  it("applies PATCH response when user idle", () => {
    const snapshot = JSON.stringify({ description: "Done" });
    expect(persistResponseShouldApply(snapshot, snapshot)).toBe(true);
  });
});

describe("daily expense draft payload preserves itemized scaffold", () => {
  it("client-style payload normalization keeps breakdown: []", () => {
    const data = {
      items: [
        {
          id: "p1",
          description: "Shop run",
          breakdown: [],
          quantity: "1",
          unitPrice: "100",
          paid: false,
        },
      ],
      subtotal: "0.00",
      total: "0.00",
    };
    const normalized = normalizeDailyExpenseItems(data) as typeof data;
    const row = normalized.items[0] as Record<string, unknown>;
    expect(dailyExpenseRowInItemizedMode(row)).toBe(true);
    expect(row.breakdown).toEqual([]);
  });

  it("normalizeDailyExpenseItems via package entry preserves children after save shape", () => {
    const data = {
      items: [
        {
          id: "p1",
          breakdown: [
            { id: "c1", description: "Rice", quantity: "2", unitPrice: "500" },
            { id: "c2", description: "Oil", quantity: "1", unitPrice: "200" },
          ],
        },
      ],
    };
    const normalized = normalizeFromPackage(data) as typeof data;
    const row = normalized.items[0] as Record<string, unknown> & {
      breakdown: unknown[];
    };
    expect(row.breakdown).toHaveLength(2);
    expect(row.lineTotal).toBe("1200.00");
  });

  it("submit validation still blocks empty itemized breakdown", () => {
    const issues = dailyExpenseRowValidationIssues({ breakdown: [] }, 0);
    expect(issues.some((i) => i.message.includes("at least one itemized line"))).toBe(true);
  });

  it("submit validation accepts complete itemized children", () => {
    const issues = dailyExpenseRowValidationIssues(
      {
        breakdown: [{ description: "Rice", quantity: 2, unitPrice: 100 }],
      },
      0,
    );
    expect(issues).toHaveLength(0);
  });
});