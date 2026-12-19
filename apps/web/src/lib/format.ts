/** Business-local time display (MVP: Nigeria). Extend when tenants declare a country. */
export const BUSINESS_TIME_DISPLAY = {
  timeZone: "Africa/Lagos",
  label: "Nigeria",
} as const;

/** Readable timestamps for table cells (fixed zone so SSR and client agree). */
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
      timeZone: BUSINESS_TIME_DISPLAY.timeZone,
    }).format(date) + ` ${BUSINESS_TIME_DISPLAY.label}`
  );
}