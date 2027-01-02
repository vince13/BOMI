"use client";

import { useState } from "react";

export function RemovalRequestForm({
  defaultEventSlug = "",
  defaultReference = "",
}: {
  defaultEventSlug?: string;
  defaultReference?: string;
}) {
  const [eventSlug, setEventSlug] = useState(defaultEventSlug);
  const [mediaReference, setMediaReference] = useState(defaultReference);
  const [reason, setReason] = useState("privacy");
  const [details, setDetails] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterContact, setRequesterContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/public/moments/removal-requests", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          eventSlug: eventSlug.trim(),
          ...(mediaReference.trim() ? { mediaReference: mediaReference.trim().toUpperCase() } : {}),
          reason,
          details: details.trim(),
          ...(requesterName.trim() ? { requesterName: requesterName.trim() } : {}),
          ...(requesterContact.trim() ? { requesterContact: requesterContact.trim() } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { reference?: string; message?: string }
        | null;
      if (response.status !== 202 || !body?.reference) {
        setError(body?.message ?? "The removal request could not be submitted. Please check the details.");
        return;
      }
      setReference(body.reference);
      setDetails("");
    } catch {
      setError("The removal request could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (reference) {
    return (
      <div className="rounded-2xl border border-[#b9d8c6] bg-[#edf7f1] p-5 text-center" role="status">
        <p className="text-2xl" aria-hidden>
          ✓
        </p>
        <h2 className="bs-display mt-2 text-2xl text-[#1f6b4a]">Request received</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#28523d]">
          Your request reference is <span className="font-mono font-semibold">{reference}</span>. The
          event organiser can review it in BOMI Moments. Please keep this reference if you need to
          follow up. Submitting a request does not automatically remove a photo; the organiser will
          review it and record a decision.
        </p>
        <button
          type="button"
          className="bs-btn bs-btn-light mt-5"
          onClick={() => {
            setReference("");
            setMediaReference("");
          }}
        >
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="removal-event" className="bs-label">
          Event slug or event link name <span aria-hidden>*</span>
        </label>
        <input
          id="removal-event"
          className="bs-input"
          required
          maxLength={80}
          placeholder="e.g. alpha-gala"
          value={eventSlug}
          disabled={busy}
          onChange={(event) => setEventSlug(event.target.value)}
        />
        <p className="text-xs text-[var(--bs-muted)]">
          Use the event identifier shown in the event page address (the part after the events path or
          gallery link).
        </p>
      </div>
      <div className="grid gap-2">
        <label htmlFor="removal-reference" className="bs-label">
          Photo reference (optional)
        </label>
        <input
          id="removal-reference"
          className="bs-input font-mono"
          maxLength={14}
          placeholder="MOM-XXXXXXXXXX"
          value={mediaReference}
          disabled={busy}
          onChange={(event) => setMediaReference(event.target.value)}
        />
        <p className="text-xs text-[var(--bs-muted)]">
          Leave blank to raise an event-level privacy concern. The photo reference appears on the
          gallery page under each approved photo.
        </p>
      </div>
      <div className="grid gap-2">
        <label htmlFor="removal-reason" className="bs-label">
          Reason
        </label>
        <select
          id="removal-reason"
          className="bs-select"
          value={reason}
          disabled={busy}
          onChange={(event) => setReason(event.target.value)}
        >
          <option value="privacy">Privacy concern</option>
          <option value="consent">I do not consent to this photo</option>
          <option value="incorrect">Incorrect or misleading context</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div className="grid gap-2">
        <label htmlFor="removal-details" className="bs-label">
          What should the organiser know? <span aria-hidden>*</span>
        </label>
        <textarea
          id="removal-details"
          className="bs-input min-h-28"
          required
          minLength={5}
          maxLength={2000}
          value={details}
          disabled={busy}
          onChange={(event) => setDetails(event.target.value)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <label htmlFor="removal-name" className="bs-label">
            Your name (optional)
          </label>
          <input
            id="removal-name"
            className="bs-input"
            maxLength={120}
            value={requesterName}
            disabled={busy}
            onChange={(event) => setRequesterName(event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <label htmlFor="removal-contact" className="bs-label">
            Contact (optional)
          </label>
          <input
            id="removal-contact"
            className="bs-input"
            maxLength={200}
            placeholder="Email or phone for follow-up"
            value={requesterContact}
            disabled={busy}
            onChange={(event) => setRequesterContact(event.target.value)}
          />
        </div>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-sm text-[#7a4a12]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary min-h-12" disabled={busy}>
          {busy ? "Submitting…" : "Submit removal request"}
        </button>
      </div>
      <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
        Do not include sensitive identity documents or unnecessary personal information. The organiser
        sees the details you submit so they can review the request.
      </p>
    </form>
  );
}
