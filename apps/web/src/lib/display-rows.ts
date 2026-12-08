import type { JsonRecord } from "./records";

/** Build a lookup map from id → display label for table enrichment. */
export function labelMap(
  rows: JsonRecord[],
  idKey = "id",
  labelKeys: readonly string[] = ["name", "code", "title", "description"],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows) {
    const id = String(row[idKey] ?? "");
    if (!id) continue;
    let label = "";
    for (const key of labelKeys) {
      if (row[key] != null && String(row[key]).trim()) {
        label = String(row[key]);
        break;
      }
    }
    map.set(id, label || `${id.slice(0, 8)}…`);
  }
  return map;
}

export function enrichRowLabels(
  rows: JsonRecord[],
  specs: readonly {
    sourceKey: string;
    targetKey: string;
    lookup: Map<string, string>;
  }[],
): JsonRecord[] {
  return rows.map((row) => {
    const next = { ...row };
    for (const { sourceKey, targetKey, lookup } of specs) {
      const raw = row[sourceKey];
      if (raw == null || raw === "") {
        next[targetKey] = "—";
        continue;
      }
      next[targetKey] = lookup.get(String(raw)) ?? String(raw);
    }
    return next;
  });
}