/** Deterministic, readable timestamps for table cells (UTC, so SSR and client agree). */
export function formatDateTime(value: unknown): string {
  if (value == null || value === "") return "–";
  const raw = typeof value === "string" ? value : String(value);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return (
    new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "UTC",
    }).format(date) + " UTC"
  );
}
