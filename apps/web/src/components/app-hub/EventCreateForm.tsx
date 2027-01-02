"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,80}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface EventDraft {
  name: string;
  celebrant: string;
  categoryId: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  description: string;
  publicSlug: string;
}

function slugifyEventName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function EventCreateForm({
  installationId,
  categories,
}: {
  installationId: string;
  categories: Array<{ id: string; code: string; label: string; status: string }>;
}) {
  const router = useRouter();
  const toast = useToast();
  const activeCategories = categories.filter((category) => category.status === "active");
  const defaultCategoryId =
    activeCategories.find((category) => category.code === "birthday")?.id ??
    activeCategories[0]?.id ??
    "";
  const draftKey = `bomi.moments.eventDraft.${installationId}`;
  const [name, setName] = useState("");
  const [celebrant, setCelebrant] = useState("");
  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [description, setDescription] = useState("");
  const [publicSlug, setPublicSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<EventDraft>;
        if (typeof draft.name === "string") setName(draft.name);
        if (typeof draft.celebrant === "string") setCelebrant(draft.celebrant);
        if (
          typeof draft.categoryId === "string" &&
          activeCategories.some((category) => category.id === draft.categoryId)
        ) {
          setCategoryId(draft.categoryId);
        }
        if (typeof draft.eventDate === "string") setEventDate(draft.eventDate);
        if (typeof draft.startTime === "string") setStartTime(draft.startTime);
        if (typeof draft.endTime === "string") setEndTime(draft.endTime);
        if (typeof draft.description === "string") setDescription(draft.description);
        if (typeof draft.publicSlug === "string") setPublicSlug(draft.publicSlug);
        setDraftRestored(
          Boolean(
            draft.name ||
              draft.celebrant ||
              draft.eventDate ||
              draft.startTime ||
              draft.endTime ||
              draft.description ||
              draft.publicSlug,
          ),
        );
      }
    } catch {
      // A blocked or unreadable localStorage should never block event creation.
    } finally {
      setHydrated(true);
    }
    // Only restore once per installation.
  }, [draftKey]);

  const hasDraftContent = Boolean(
    name.trim() ||
      celebrant.trim() ||
      eventDate ||
      startTime ||
      endTime ||
      description.trim() ||
      publicSlug.trim(),
  );

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (hasDraftContent) {
        const draft: EventDraft = {
          name,
          celebrant,
          categoryId,
          eventDate,
          startTime,
          endTime,
          description,
          publicSlug,
        };
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
      } else {
        window.localStorage.removeItem(draftKey);
      }
    } catch {
      // Ignore storage failures (for example private browsing quota).
    }
  }, [
    hydrated,
    draftKey,
    hasDraftContent,
    name,
    celebrant,
    categoryId,
    eventDate,
    startTime,
    endTime,
    description,
    publicSlug,
  ]);

  const trimmedSlug = publicSlug.trim();
  const generatedSlug = slugifyEventName(name);
  const slugPreview = trimmedSlug || generatedSlug;
  const slugError =
    trimmedSlug && !SLUG_PATTERN.test(trimmedSlug)
      ? "Use 2–80 lowercase letters, numbers and dashes only (no spaces, apostrophes or uppercase)."
      : "";
  const endsNextDay = Boolean(startTime && endTime && endTime < startTime);
  const missing = useMemo(() => {
    const items: string[] = [];
    if (!name.trim()) items.push("event name");
    if (!celebrant.trim()) items.push("celebrant or organiser");
    if (!categoryId) items.push("category");
    if (!eventDate) items.push("event date");
    else if (!isValidDate(eventDate)) items.push("a valid event date");
    return items;
  }, [name, celebrant, categoryId, eventDate]);
  const canSubmit =
    !busy &&
    activeCategories.length > 0 &&
    missing.length === 0 &&
    !slugError;
  const disabledReason = !canSubmit
    ? busy
      ? "Creating event…"
      : activeCategories.length === 0
        ? "Add an active event category before creating an event."
        : slugError || `Add ${missing.join(", ")} to enable creating the event.`
    : "";

  function clearDraft() {
    setName("");
    setCelebrant("");
    setCategoryId(defaultCategoryId);
    setEventDate("");
    setStartTime("");
    setEndTime("");
    setDescription("");
    setPublicSlug("");
    setError("");
    setDraftRestored(false);
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore storage failures.
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) {
      if (!error) setError(slugError || disabledReason);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/bomi/moments/events", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          installationId,
          name: name.trim(),
          celebrantOrOrganizer: celebrant.trim(),
          categoryId,
          eventDate,
          ...(startTime ? { startTime } : {}),
          ...(endTime ? { endTime } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(trimmedSlug ? { publicSlug: trimmedSlug } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;
      if (!response.ok || !body?.id) {
        setError(body?.message ?? "The event could not be created.");
        return;
      }
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // Ignore storage failures.
      }
      toast.success("Event created.");
      router.push(`/moments/${body.id}`);
      router.refresh();
    } catch {
      setError("The event could not be created. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="bs-card grid gap-4 p-6">
      <div>
        <p className="bs-kicker">New event</p>
        <h2 className="bs-display mt-1 text-2xl">Create a BOMI Moments event</h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
          Start with the event name, organiser and date. You can add times, a description and a
          custom gallery address below. Fields marked <span aria-hidden>*</span> are required.
        </p>
      </div>
      {draftRestored ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bs-line)] bg-white/70 px-3 py-2 text-xs text-[var(--bs-muted)]">
          <span>Draft restored from this device.</span>
          <button
            type="button"
            className="font-semibold text-ember underline underline-offset-2"
            onClick={clearDraft}
            disabled={busy}
          >
            Clear draft
          </button>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="event-name" className="bs-label">
            Event name <span aria-hidden>*</span>
          </label>
          <input
            id="event-name"
            className="bs-input"
            maxLength={160}
            required
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-celebrant" className="bs-label">
            Celebrant or organiser <span aria-hidden>*</span>
          </label>
          <input
            id="event-celebrant"
            className="bs-input"
            maxLength={160}
            required
            value={celebrant}
            disabled={busy}
            onChange={(event) => setCelebrant(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-category" className="bs-label">
            Category <span aria-hidden>*</span>
          </label>
          <select
            id="event-category"
            className="bs-select"
            value={categoryId}
            disabled={busy || activeCategories.length === 0}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            {activeCategories.length === 0 ? <option value="">No active categories</option> : null}
            {activeCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-date" className="bs-label">
            Event date <span aria-hidden>*</span>
          </label>
          <input
            id="event-date"
            type="date"
            className="bs-input"
            required
            value={eventDate}
            disabled={busy}
            onChange={(event) => setEventDate(event.target.value)}
          />
          {eventDate && !isValidDate(eventDate) ? (
            <p className="mt-1 text-xs text-[var(--bomi-danger)]">Choose a valid event date.</p>
          ) : null}
        </div>
        <div>
          <label htmlFor="event-start" className="bs-label">
            Start time (optional)
          </label>
          <input
            id="event-start"
            type="time"
            className="bs-input"
            value={startTime}
            disabled={busy}
            onChange={(event) => setStartTime(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-end" className="bs-label">
            End time (optional)
          </label>
          <input
            id="event-end"
            type="time"
            className="bs-input"
            value={endTime}
            disabled={busy}
            onChange={(event) => setEndTime(event.target.value)}
          />
          <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
            {endsNextDay
              ? `Ends the next day at ${endTime} (overnight event).`
              : "For overnight events, choose an end time earlier than the start time — e.g. 20:00 to 01:00."}
          </p>
        </div>
      </div>
      <div>
        <label htmlFor="event-description" className="bs-label">
          Description (optional)
        </label>
        <textarea
          id="event-description"
          className="bs-input min-h-20"
          maxLength={2000}
          value={description}
          disabled={busy}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>
      <div>
        <label htmlFor="event-slug" className="bs-label">
          Public gallery address (optional)
        </label>
        <input
          id="event-slug"
          className="bs-input font-mono text-sm"
          maxLength={80}
          placeholder={generatedSlug ? `e.g. ${generatedSlug}` : "e.g. vincents-birthday-2027"}
          value={publicSlug}
          disabled={busy}
          onChange={(event) => setPublicSlug(event.target.value)}
          aria-invalid={Boolean(slugError)}
          aria-describedby="event-slug-help"
        />
        <p id="event-slug-help" className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
          {slugError ? (
            <span role="alert" className="text-[var(--bomi-danger)]">
              {slugError}
            </span>
          ) : (
            <>
              Leave blank and BOMI will create it from the event name.{" "}
              {slugPreview ? (
                <>
                  Gallery link:{" "}
                  <span className="font-mono text-[var(--bs-ink)]">
                    /moments/gallery/{slugPreview}
                  </span>
                </>
              ) : null}
            </>
          )}
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={!canSubmit}
        >
          {busy ? "Creating…" : "Create event"}
        </button>
        {disabledReason ? (
          <p className="text-xs text-[var(--bs-muted)]" aria-live="polite">
            {disabledReason}
          </p>
        ) : (
          <p className="text-xs text-[var(--bs-muted)]" aria-live="polite">
            Ready to create. You can edit details, upload access and gallery settings after saving.
          </p>
        )}
      </div>
    </form>
  );
}
