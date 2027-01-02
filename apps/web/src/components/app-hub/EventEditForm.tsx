"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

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

  async function submit(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (busy || event.status === "archived") return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${event.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          name: name.trim(),
          celebrantOrOrganizer: celebrant.trim(),
          categoryId,
          eventDate,
          startTime: startTime || null,
          endTime: endTime || null,
          description: description.trim() || null,
          publicSlug: publicSlug.trim(),
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The event could not be updated.");
        return;
      }
      toast.success("Event details updated.");
      router.refresh();
    } catch {
      setError("The event could not be updated. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-event-name" className="bs-label">
            Event name
          </label>
          <input
            id="edit-event-name"
            className="bs-input"
            value={name}
            disabled={busy || event.status === "archived"}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-event-celebrant" className="bs-label">
            Celebrant or organiser
          </label>
          <input
            id="edit-event-celebrant"
            className="bs-input"
            value={celebrant}
            disabled={busy || event.status === "archived"}
            onChange={(e) => setCelebrant(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-event-category" className="bs-label">
            Category
          </label>
          <select
            id="edit-event-category"
            className="bs-select"
            value={categoryId}
            disabled={busy || event.status === "archived"}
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
            Event date
          </label>
          <input
            id="edit-event-date"
            type="date"
            className="bs-input"
            value={eventDate}
            disabled={busy || event.status === "archived"}
            onChange={(e) => setEventDate(e.target.value)}
          />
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
            disabled={busy || event.status === "archived"}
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
            disabled={busy || event.status === "archived"}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </div>
      </div>
      <div>
        <label htmlFor="edit-event-description" className="bs-label">
          Description
        </label>
        <textarea
          id="edit-event-description"
          className="bs-input min-h-20"
          value={description}
          disabled={busy || event.status === "archived"}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="edit-event-slug" className="bs-label">
          Public gallery slug
        </label>
        <input
          id="edit-event-slug"
          className="bs-input"
          value={publicSlug}
          disabled={busy || event.status === "archived"}
          onChange={(e) => setPublicSlug(e.target.value)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary" disabled={busy || event.status === "archived"}>
          {busy ? "Saving…" : "Save event details"}
        </button>
      </div>
    </form>
  );
}
