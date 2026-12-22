/** Default when tenant settings are unavailable (SSR fallback). */
export const BUSINESS_TIME_DISPLAY = {
  timeZone: "Africa/Lagos",
  label: "Nigeria",
} as const;

export type BusinessTimeDisplay = {
  timeZone: string;
  label: string;
};

/** Readable timestamps using tenant business time (fixed zone per request for SSR/client parity). */
export function formatDateTimeWithDisplay(
  value: unknown,
  display: BusinessTimeDisplay = BUSINESS_TIME_DISPLAY,
): string {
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
      timeZone: display.timeZone,
    }).format(date) + ` ${display.label}`
  );
}

/** @deprecated Use formatDateTimeWithDisplay with tenant settings from TimeZoneProvider. */
export function formatDateTime(value: unknown): string {
  return formatDateTimeWithDisplay(value, BUSINESS_TIME_DISPLAY);
}

/** Shorter timestamp for dense tables (no year or time-zone label). */
export function formatDateTimeCompact(
  value: unknown,
  display: BusinessTimeDisplay = BUSINESS_TIME_DISPLAY,
): string {
  if (value == null || value === "") return "–";
  const raw = typeof value === "string" ? value : String(value);
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: display.timeZone,
  }).format(date);
}