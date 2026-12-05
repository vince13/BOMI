"use client";
import { useState } from "react";
export function AnnotationViewer() {
  const [id, setId] = useState("");
  const [notes, setNotes] = useState<Array<{ id: string; note: string; created_at: string }>>([]);
  const [state, setState] = useState<"idle" | "loading" | "empty" | "error">("idle");
  const [message, setMessage] = useState("");
  async function load(event: React.FormEvent) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    setNotes([]);
    try {
      const response = await fetch(
        `/api/bomi/evidence/objects/${encodeURIComponent(id)}/annotations`,
        { cache: "no-store" },
      );
      const body = (await response.json()) as { message?: string };
      if (!response.ok) {
        setState("error");
        setMessage(body.message ?? "Annotations unavailable.");
        return;
      }
      if (!Array.isArray(body)) {
        setState("error");
        setMessage("Annotations unavailable.");
        return;
      }
      setNotes(body as Array<{ id: string; note: string; created_at: string }>);
      setState(body.length === 0 ? "empty" : "idle");
    } catch {
      setState("error");
      setMessage("Annotations unavailable.");
    }
  }
  return (
    <section className="mt-6 rounded-xl border p-4">
      <h2 className="font-semibold">Evidence annotations</h2>
      <form onSubmit={load} className="mt-3 flex flex-wrap gap-2">
        <label>
          Evidence object UUID
          <input
            value={id}
            onChange={(event) => setId(event.target.value)}
            required
            pattern="[0-9a-fA-F-]{36}"
            className="mt-1 rounded border px-2 py-2"
          />
        </label>
        <button className="rounded border px-3 py-2">Load annotations</button>
      </form>
      {state === "loading" && <p role="status">Loading annotations…</p>}
      {state === "empty" && <p>No annotations are visible; not proof of no event.</p>}
      {state === "error" && <p role="alert">{message} Unavailable is not empty.</p>}
      {notes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {notes.map((note) => (
            <li key={note.id}>
              <p>{note.note}</p>
              <p className="text-xs">{note.created_at}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
