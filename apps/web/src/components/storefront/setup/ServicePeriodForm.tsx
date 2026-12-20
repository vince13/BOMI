"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../ToastProvider";
import type { WorkspaceServicePeriod } from "../../../lib/storefront-workspace.server";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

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
  const [dayOfWeek, setDayOfWeek] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!dayOfWeek) {
      setError("Choose the approved day for this service period.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/commerce/service-periods", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          storefrontId,
          name: name.trim(),
          dayOfWeek: Number.parseInt(dayOfWeek, 10),
          startTime,
          endTime,
        }),
      });
      const body = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(body.message ?? "The service period could not be added.");
      toast.success("Service period added.");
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
        Name your lunch, dinner or weekend windows. Customers see them on the storefront.
      </p>
      <form onSubmit={create} className="mt-5 grid gap-3 sm:grid-cols-5">
        <div className="sm:col-span-2">
          <label htmlFor="sp-name" className="bs-label">
            Name
          </label>
          <input
            id="sp-name"
            className="bs-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="sp-day" className="bs-label">
            Day
          </label>
          <select
            id="sp-day"
            className="bs-select"
            value={dayOfWeek}
            onChange={(event) => setDayOfWeek(event.target.value)}
          >
            <option value="">Choose day</option>
            {DAYS.map((day, index) => (
              <option key={day} value={String(index)}>
                {day}
              </option>
            ))}
          </select>
        </div>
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
        <div className="sm:col-span-5 flex justify-end">
          <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Add service period"}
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
