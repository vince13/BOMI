"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { WorkspaceServicePeriod } from "../../../lib/storefront-workspace.server";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function toggleDay(selected: Set<number>, day: number): Set<number> {
  const next = new Set(selected);
  if (next.has(day)) next.delete(day);
  else next.add(day);
  return next;
}

export function ServicePeriodForm({
  storefrontId,
  periods,
}: {
  storefrontId: string;
  periods: readonly WorkspaceServicePeriod[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [selectedDays, setSelectedDays] = useState<Set<number>>(() => new Set());
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (selectedDays.size === 0) {
      setError("Choose at least one day for this service period.");
      return;
    }
    setBusy(true);
    try {
      const days = [...selectedDays].sort((left, right) => left - right);
      let created = 0;
      for (const dayOfWeek of days) {
        const response = await fetch("/api/bomi/commerce/service-periods", {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            storefrontId,
            name: name.trim(),
            dayOfWeek,
            startTime,
            endTime,
          }),
        });
        const body = (await response.json()) as { message?: string };
        if (!response.ok) {
          throw new Error(
            body.message ??
              `The service period could not be added for ${DAYS[dayOfWeek] ?? "that day"}.`,
          );
        }
        created += 1;
      }
      toast.success(
        created === 1
          ? "Service period added."
          : `Service period added for ${created} days.`,
      );
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "The service period could not be added.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/commerce/service-periods/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ status: "withdrawn" }),
      });
      if (!response.ok) throw new Error("The service period could not be withdrawn.");
      toast.success("Service period withdrawn.");
      router.refresh();
    } catch (withdrawError) {
      setError(
        withdrawError instanceof Error
          ? withdrawError.message
          : "The service period could not be withdrawn.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bs-card p-5 sm:p-6">
      <p className="bs-kicker">Service periods</p>
      <h2 className="bs-display mt-1 text-2xl">When the kitchen is serving.</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
        Name your lunch, dinner or weekend windows. Select several days at once to create matching
        periods with the same hours.
      </p>
      <form onSubmit={create} className="mt-5 grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sp-name" className="bs-label">
              Name
            </label>
            <input
              id="sp-name"
              className="bs-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Lunch service"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-start" className="bs-label">
                Start
              </label>
              <input
                id="sp-start"
                type="time"
                className="bs-input"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="sp-end" className="bs-label">
                End
              </label>
              <input
                id="sp-end"
                type="time"
                className="bs-input"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                required
              />
            </div>
          </div>
        </div>

        <fieldset className="rounded-xl border border-[var(--bs-line)] bg-[#fbf7f0] p-3">
          <legend className="px-1 text-xs font-semibold text-[var(--bs-ink)]">Days</legend>
          <p className="mb-2 text-xs text-[var(--bs-muted)]">
            Tick every day this window applies. One submit creates one period per day with the same
            name and hours.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="bs-btn bs-btn-light px-2 py-1 text-[0.65rem]"
              onClick={() => setSelectedDays(new Set([1, 2, 3, 4, 5]))}
            >
              Weekdays
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-light px-2 py-1 text-[0.65rem]"
              onClick={() => setSelectedDays(new Set([0, 6]))}
            >
              Weekend
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-light px-2 py-1 text-[0.65rem]"
              onClick={() => setSelectedDays(new Set([0, 1, 2, 3, 4, 5, 6]))}
            >
              Every day
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-light px-2 py-1 text-[0.65rem]"
              onClick={() => setSelectedDays(new Set())}
            >
              Clear
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {DAYS.map((day, index) => {
              const checked = selectedDays.has(index);
              return (
                <label
                  key={day}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    checked
                      ? "border-[#1f6b4a] bg-[#edf7f1] text-[#1f6b4a]"
                      : "border-[var(--bs-line)] bg-white text-[var(--bs-muted)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={checked}
                    onChange={() => setSelectedDays((current) => toggleDay(current, index))}
                  />
                  {day}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="flex justify-end">
          <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
            {busy
              ? "Saving…"
              : selectedDays.size > 1
                ? `Add ${selectedDays.size} service periods`
                : "Add service period"}
          </button>
        </div>
      </form>
      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
      <div className="mt-5 divide-y divide-[var(--bs-line)] border-t border-[var(--bs-line)]">
        {periods.length === 0 ? (
          <p className="py-4 text-sm text-[var(--bs-muted)]">No service periods yet.</p>
        ) : null}
        {periods.map((period) => (
          <div
            key={period.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
          >
            <span>
              <strong className="font-semibold">{period.name}</strong>{" "}
              <span className="text-[var(--bs-muted)]">
                · {DAYS[period.dayOfWeek] ?? "Day"} · {period.startTime.slice(0, 5)}–
                {period.endTime.slice(0, 5)}
              </span>
            </span>
            {period.status === "active" ? (
              <button
                type="button"
                className="text-xs text-[var(--bs-muted)] underline-offset-4 hover:underline"
                disabled={busy}
                onClick={() => void withdraw(period.id)}
              >
                Withdraw
              </button>
            ) : (
              <span className="text-xs uppercase tracking-[0.1em] text-[var(--bs-muted)]">
                Withdrawn
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}