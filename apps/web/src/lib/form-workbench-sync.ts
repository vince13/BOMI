/** Parse API/RSC `updated_at` for ordering. Returns null when unusable. */
export function parseServerUpdatedAtMs(value: string | undefined | null): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * True when an incoming server-prop snapshot is strictly newer than the latest
 * acknowledged server timestamp (from PATCH or a prior newer prop sync).
 */
export function isServerSnapshotNewer(
  incomingUpdatedAt: string | undefined | null,
  acknowledgedUpdatedAt: string | undefined | null,
): boolean {
  const incomingMs = parseServerUpdatedAtMs(incomingUpdatedAt);
  if (incomingMs === null) return false;
  const ackMs = parseServerUpdatedAtMs(acknowledgedUpdatedAt);
  if (ackMs === null) return true;
  return incomingMs > ackMs;
}

/** Mirrors post-PATCH stillEditing guard in FormWorkbench. */
export function persistResponseShouldApply(
  currentPayloadJson: string,
  snapshotJson: string,
): boolean {
  return currentPayloadJson === snapshotJson;
}