const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export interface ZonedDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number;
}

export function zonedParts(date: Date, timeZone: string): ZonedDateTimeParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") {
      parts[part.type] = part.value;
    }
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
    dayOfWeek: WEEKDAYS.indexOf(parts.weekday as (typeof WEEKDAYS)[number]),
  };
}

export function localDateKey(date: Date, timeZone: string): string {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function minutesSinceMidnight(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export type SlotRejection =
  "slot_day_mismatch" | "slot_time_mismatch" | "slot_cutoff_passed" | "slot_lead_time_not_met";

export interface SlotWindow {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  cutoffMinutes: number;
}

export function validateSlotWindow(input: {
  requestedFor: Date;
  now: Date;
  timeZone: string;
  slot: SlotWindow;
  leadTimeMinutes: number;
}): { ok: true } | { ok: false; reason: SlotRejection } {
  const { requestedFor, now, timeZone, slot } = input;
  if (requestedFor.getTime() < now.getTime() + input.leadTimeMinutes * 60_000) {
    return { ok: false, reason: "slot_lead_time_not_met" };
  }
  const requested = zonedParts(requestedFor, timeZone);
  if (requested.dayOfWeek !== slot.dayOfWeek) {
    return { ok: false, reason: "slot_day_mismatch" };
  }
  const start = parseClock(slot.startTime);
  const end = parseClock(slot.endTime);
  if (start === null || end === null) {
    return { ok: false, reason: "slot_time_mismatch" };
  }
  const requestedMinute = requested.hour * 60 + requested.minute;
  if (requestedMinute < start || requestedMinute >= end) {
    return { ok: false, reason: "slot_time_mismatch" };
  }
  const requestedDate = localDateKey(requestedFor, timeZone);
  const today = localDateKey(now, timeZone);
  if (requestedDate === today && minutesSinceMidnight(now, timeZone) + slot.cutoffMinutes > start) {
    return { ok: false, reason: "slot_cutoff_passed" };
  }
  return { ok: true };
}
