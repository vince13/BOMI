import { validateSlotWindow, zonedParts } from "./time";

describe("storefront time and slot validation", () => {
  const lagos = "Africa/Lagos";

  it("resolves Lagos local time and weekday", () => {
    const parts = zonedParts(new Date("2026-12-14T10:30:00+01:00"), lagos);
    expect(parts).toMatchObject({ year: 2026, month: 12, day: 14, hour: 10, minute: 30 });
    expect(parts.dayOfWeek).toBe(1);
  });

  it("accepts a requested time inside the active slot", () => {
    const result = validateSlotWindow({
      requestedFor: new Date("2026-12-14T10:00:00+01:00"),
      now: new Date("2026-12-14T08:00:00+01:00"),
      timeZone: lagos,
      slot: { dayOfWeek: 1, startTime: "09:00:00", endTime: "12:00:00", cutoffMinutes: 30 },
      leadTimeMinutes: 60,
    });
    expect(result).toEqual({ ok: true });
  });

  it("rejects the wrong day, time, cut-off and lead time", () => {
    const base = {
      requestedFor: new Date("2026-12-14T10:00:00+01:00"),
      now: new Date("2026-12-14T08:00:00+01:00"),
      timeZone: lagos,
      slot: { dayOfWeek: 1, startTime: "09:00:00", endTime: "12:00:00", cutoffMinutes: 30 },
      leadTimeMinutes: 60,
    };
    expect(
      validateSlotWindow({ ...base, requestedFor: new Date("2026-12-15T10:00:00+01:00") }),
    ).toEqual({ ok: false, reason: "slot_day_mismatch" });
    expect(
      validateSlotWindow({ ...base, requestedFor: new Date("2026-12-14T13:00:00+01:00") }),
    ).toEqual({ ok: false, reason: "slot_time_mismatch" });
    expect(
      validateSlotWindow({
        ...base,
        now: new Date("2026-12-14T09:00:00+01:00"),
        requestedFor: new Date("2026-12-14T10:00:00+01:00"),
      }),
    ).toEqual({ ok: false, reason: "slot_cutoff_passed" });
    expect(
      validateSlotWindow({
        ...base,
        now: new Date("2026-12-14T09:30:00+01:00"),
        requestedFor: new Date("2026-12-14T10:00:00+01:00"),
      }),
    ).toEqual({ ok: false, reason: "slot_lead_time_not_met" });
  });
});
