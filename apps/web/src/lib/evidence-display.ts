import type { JsonRecord } from "./records";

/** Derive a human file label from a tenant-scoped object key (never expose bucket secrets). */
export function evidenceFileLabel(objectKey: string): string {
  const key = objectKey.trim();
  if (!key) return "evidence-file";
  const leaf = key.includes("/") ? (key.split("/").pop() ?? key) : key;
  return leaf || "evidence-file";
}

export function evidenceDownloadFileName(row: {
  object_key?: unknown;
  content_type?: unknown;
}): string {
  const base = evidenceFileLabel(String(row.object_key ?? ""));
  if (base.includes(".")) return base;
  const type = String(row.content_type ?? "").toLowerCase();
  const ext =
    type === "application/pdf"
      ? ".pdf"
      : type === "image/png"
        ? ".png"
        : type === "image/jpeg"
          ? ".jpg"
          : type.startsWith("text/")
            ? ".txt"
            : "";
  return `${base}${ext}`;
}

export function enrichEvidenceRows(
  rows: JsonRecord[],
  scopeLabels: Map<string, string>,
): JsonRecord[] {
  return rows.map((row) => {
    const scopeType = String(row.scope_type ?? "");
    const scopeId = String(row.scope_id ?? "");
    const scopeKey = `${scopeType}:${scopeId}`;
    return {
      ...row,
      file_label: evidenceFileLabel(String(row.object_key ?? "")),
      scope_label: scopeLabels.get(scopeKey) ?? scopeType,
    };
  });
}

export function scopeLabelMap(
  nodes: ReadonlyArray<{ id: string; name: string; scopeType: string }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const node of nodes) {
    map.set(`${node.scopeType}:${node.id}`, node.name);
  }
  return map;
}