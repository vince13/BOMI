/** Formats an event time range; an end time earlier than start time means next day. */
export function formatEventTimeRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): string {
  const start = startTime?.trim() ?? "";
  const end = endTime?.trim() ?? "";
  if (!start && !end) return "";
  if (start && !end) return start;
  if (!start && end) return `until ${end}`;
  return `${start}–${end}${end < start ? " (next day)" : ""}`;
}

export function formatEventDateAndTime(
  dateLabel: string,
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): string {
  const range = formatEventTimeRange(startTime, endTime);
  return range ? `${dateLabel} · ${range}` : dateLabel;
}
