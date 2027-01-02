"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";
import { formatEventTimeRange } from "../../lib/moments-time";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,80}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function EventEditForm({
  event,
  categories,
}: {
  event: {
    id: string;
    name: string;
    celebrantOrOrganizer: string;
    categoryId: string;
    eventDate: string;
    startTime: string | null;
    endTime: string | null;
    description: string | null;
    publicSlug: string;
    status: string;
  };
  categories: Array<{ id: string; label: string; code: string; status: string }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(event.name);
  const [celebrant, setCelebrant] = useState(event.celebrantOrOrganizer);
  const [categoryId, setCategoryId] = useState(event.categoryId);
  const [eventDate, setEventDate] = useState(event.eventDate);
  const [startTime, setStartTime] = useState(event.startTime ?? "");
  const [endTime, setEndTime] = useState(event.endTime ?? "");
  const [description, setDescription] = useState(event.description ?? "");
  const [publicSlug, setPublicSlug] = useState(event.publicSlug);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const archived = event.status === "archived";

  const normalized = useMemo(
    () => ({
      name: name.trim(),
      celebrantOrOrganizer: celebrant.trim(),
      categoryId,
      eventDate,
      startTime: startTime || null,
      endTime: endTime || null,
      description: description.trim() || null,
      publicSlug: publicSlug.trim(),
    }),
    [name, celebrant, categoryId, eventDate, startTime, endTime, description, publicSlug],
  );
  const initial = useMemo(
    () => ({
      name: event.name.trim(),
      celebrantOrOrganizer: event.celebrantOrOrganizer.trim(),
      categoryId: event.categoryId,
      eventDate: event.eventDate,
      startTime: event.startTime || null,
      endTime: event.endTime || null,
      description: event.description?.trim() || null,
      publicSlug: event.publicSlug.trim(),
    }),
    [event],
  );
  const dirty = JSON.stringify(normalized) !== JSON.stringify(initial);
  const missing = useMemo(() => {
    const items: string[] = [];
    if (!normalized.name) items.push("event name");
    if (!normalized.celebrantOrOrganizer) items.push("celebrant or organiser");
    if (!normalized.categoryId) items.push("category");
    if (!normalized.eventDate) items.push("event date");
    else if (!isValidDate(normalized.eventDate)) items.push("a valid event date");
    if (!normalized.publicSlug) items.push("public gallery address");
    return items;
  }, [normalized]);
  const slugError =
    normalized.publicSlug && !SLUG_PATTERN.test(normalized.publicSlug)
      ? "Use 2–80 lowercase letters, numbers and dashes only (no spaces, apostrophes or uppercase)."
      : "";
  const endsNextDay = Boolean(
    normalized.startTime && normalized.endTime && normalized.endTime < normalized.startTime,
  );
  const valid = missing.length === 0 && !slugError;
  const canSave = editing && !busy && !archived && valid && dirty;
  const disabledReason = !editing
    ? ""
    : archived
      ? "Archived events are read-only."
      : slugError || (missing.length ? `Add ${missing.join(", ")}.` : !dirty ? "No changes to save." : "");

  function resetToEvent() {
    setName(event.name);
    setCelebrant(event.celebrantOrOrganizer);
    setCategoryId(event.categoryId);
    setEventDate(event.eventDate);
    setStartTime(event.startTime ?? "");
    setEndTime(event.endTime ?? "");
    setDescription(event.description ?? "");
    setPublicSlug(event.publicSlug);
    setError("");
  }

  async function submit(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!canSave) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${event.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(normalized),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The event could not be updated.");
        return;
      }
      toast.success("Event details updated.");
      setEditing(false);
      router.refresh();
    } catch {
      setError("The event could not be updated. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    const categoryLabel =
      categories.find((category) => category.id === event.categoryId)?.label ?? "Category";
    return (
      <div className="grid gap-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[var(--bs-muted)]">Event name</dt>
            <dd className="mt-0.5 font-semibold">{event.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--bs-muted)]">Celebrant or organiser</dt>
            <dd className="mt-0.5 font-semibold">{event.celebrantOrOrganizer}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--bs-muted)]">Category</dt>
            <dd className="mt-0.5 font-semibold">{categoryLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--bs-muted)]">Date and time</dt>
            <dd className="mt-0.5 font-semibold">
              {event.eventDate}
              {formatEventTimeRange(event.startTime, event.endTime)
                ? ` · ${formatEventTimeRange(event.startTime, event.endTime)}`
                : ""}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[var(--bs-muted)]">Description</dt>
            <dd className="mt-0.5 whitespace-pre-wrap">
              {event.description || "No description added."}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[var(--bs-muted)]">Public gallery address</dt>
            <dd className="mt-0.5 font-mono text-xs">/moments/gallery/{event.publicSlug}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="bs-btn bs-btn-light disabled:opacity-50"
            disabled={archived || busy}
            onClick={() => {
              resetToEvent();
              setEditing(true);
            }}
          >
            Edit details
          </button>
          {archived ? (
            <p className="text-xs text-[var(--bs-muted)]">
              Archived events are read-only.
            </p>
          ) : (
            <p className="text-xs text-[var(--bs-muted)]">
              Click Edit details to change the name, date, times, description or public address.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-event-name" className="bs-label">
            Event name <span aria-hidden>*</span>
          </label>
          <input
            id="edit-event-name"
            className="bs-input"
            maxLength={160}
            required
            value={name}
            disabled={busy || archived}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-event-celebrant" className="bs-label">
            Celebrant or organiser <span aria-hidden>*</span>
          </label>
          <input
            id="edit-event-celebrant"
            className="bs-input"
            maxLength={160}
            required
            value={celebrant}
            disabled={busy || archived}
            onChange={(e) => setCelebrant(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-event-category" className="bs-label">
            Category <span aria-hidden>*</span>
          </label>
          <select
            id="edit-event-category"
            className="bs-select"
            value={categoryId}
            disabled={busy || archived}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            {categories
              .filter((category) => category.status === "active" || category.id === event.categoryId)
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
          </select>
        </div>
        <div>
          <label htmlFor="edit-event-date" className="bs-label">
            Event date <span aria-hidden>*</span>
          </label>
          <input
            id="edit-event-date"
            type="date"
            className="bs-input"
            required
            value={eventDate}
            disabled={busy || archived}
            onChange={(e) => setEventDate(e.target.value)}
          />
          {eventDate && !isValidDate(eventDate) ? (
            <p className="mt-1 text-xs text-[var(--bomi-danger)]">Choose a valid event date.</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="edit-event-start" className="bs-label">
            Start time
          </label>
          <input
            id="edit-event-start"
            type="time"
            className="bs-input"
            value={startTime}
            disabled={busy || archived}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-event-end" className="bs-label">
            End time
          </label>
          <input
            id="edit-event-end"
            type="time"
            className="bs-input"
            value={endTime}
            disabled={busy || archived}
            onChange={(e) => setEndTime(e.target.value)}
          />
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            {endsNextDay
              ? `Ends the next day at ${endTime} (overnight event).`
              : "If the end time is earlier than the start time, the event is treated as ending the next day."}
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="edit-event-description" className="bs-label">
          Description
        </label>
        <textarea
          id="edit-event-description"
          className="bs-input min-h-20"
          maxLength={2000}
          value={description}
          disabled={busy || archived}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="edit-event-slug" className="bs-label">
          Public gallery address <span aria-hidden>*</span>
        </label>
        <input
          id="edit-event-slug"
          className="bs-input font-mono text-sm"
          maxLength={80}
          value={publicSlug}
          disabled={busy || archived}
          onChange={(e) => setPublicSlug(e.target.value)}
          aria-invalid={Boolean(slugError)}
        />
        <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
          {slugError ? (
            <span role="alert" className="text-[var(--bomi-danger)]">
              {slugError}
            </span>
          ) : (
            <>
              Lowercase letters, numbers and dashes only. Used in{" "}
              <span className="font-mono text-[var(--bs-ink)]">
                /moments/gallery/{publicSlug.trim() || "..."}
              </span>
              .
            </>
          )}
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={!canSave}
        >
          {busy ? "Saving…" : dirty ? "Save changes" : "Saved"}
        </button>
        <button
          type="button"
          className="bs-btn bs-btn-light"
          disabled={busy || archived}
          onClick={() => {
            resetToEvent();
            setEditing(false);
          }}
        >
          Cancel
        </button>
        {disabledReason && dirty ? (
          <p className="text-xs text-[var(--bomi-danger)]">{disabledReason}</p>
        ) : !dirty ? (
          <p className="text-xs text-[var(--bs-muted)]">No changes to save.</p>
        ) : null}
      </div>
    </form>
  );
}
