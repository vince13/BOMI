"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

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
  const [name, setName] = useState("");
  const [celebrant, setCelebrant] = useState("");
  const [categoryId, setCategoryId] = useState(
    activeCategories.find((category) => category.code === "birthday")?.id ??
      activeCategories[0]?.id ??
      "",
  );
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [description, setDescription] = useState("");
  const [publicSlug, setPublicSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!name.trim() || !celebrant.trim() || !eventDate || !categoryId) {
      setError("Enter the event name, celebrant or organiser, date and category.");
      return;
    }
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
          ...(publicSlug.trim() ? { publicSlug: publicSlug.trim() } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { id?: string; message?: string }
        | null;
      if (!response.ok || !body?.id) {
        setError(body?.message ?? "The event could not be created.");
        return;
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
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="event-name" className="bs-label">
            Event name
          </label>
          <input
            id="event-name"
            className="bs-input"
            maxLength={160}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-celebrant" className="bs-label">
            Celebrant or organiser
          </label>
          <input
            id="event-celebrant"
            className="bs-input"
            maxLength={160}
            value={celebrant}
            disabled={busy}
            onChange={(event) => setCelebrant(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-category" className="bs-label">
            Category
          </label>
          <select
            id="event-category"
            className="bs-select"
            value={categoryId}
            disabled={busy}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            {activeCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-date" className="bs-label">
            Event date
          </label>
          <input
            id="event-date"
            type="date"
            className="bs-input"
            value={eventDate}
            disabled={busy}
            onChange={(event) => setEventDate(event.target.value)}
          />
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
          Public gallery slug (optional — generated from the name if empty)
        </label>
        <input
          id="event-slug"
          className="bs-input"
          maxLength={80}
          placeholder="e.g. vincents-birthday-2027"
          value={publicSlug}
          disabled={busy}
          onChange={(event) => setPublicSlug(event.target.value)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary" disabled={busy}>
          {busy ? "Creating…" : "Create event"}
        </button>
      </div>
    </form>
  );
}
