"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "./ToastProvider";

export function EvidenceAnnotationForm({ evidenceId }: { evidenceId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!note.trim()) {
      setError("Write a note before saving.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/evidence/objects/${evidenceId}/annotations`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ note: note.trim() }),
      });
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "The annotation could not be saved.");
        return;
      }
      setNote("");
      toast.success("Annotation saved. The original file is unchanged.");
      router.refresh();
    } catch {
      setError("The annotation could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
      <label className="block text-sm font-medium">
        Add a note
        <textarea
          className="bomi-input bomi-focus-ring mt-1 min-h-20 w-full"
          value={note}
          maxLength={4000}
          onChange={(event) => setNote(event.target.value)}
          placeholder="What does this original show, and what should a reviewer know?"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="bomi-btn-secondary bomi-focus-ring disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save annotation"}
        </button>
        <span className="text-xs text-[var(--bomi-text-muted)]">
          Annotations never change the original or its checksum.
        </span>
      </div>
      {error ? (
        <p role="alert" className="mt-2 rounded bg-red-50 p-2 text-sm text-red-900">
          {error}
        </p>
      ) : null}
    </form>
  );
}
