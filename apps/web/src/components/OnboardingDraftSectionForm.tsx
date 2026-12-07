"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface Field {
  name: string;
  label: string;
  type?: "text" | "textarea";
  required?: boolean;
  help?: string;
}

interface Props {
  title: string;
  description: string;
  sessionId: string;
  expectedRevision: number;
  sectionKey: string;
  fields: readonly Field[];
  initialValues: Record<string, string>;
  baseDraft: Record<string, unknown>;
  editable: boolean;
}

export function OnboardingDraftSectionForm({
  title,
  description,
  sessionId,
  expectedRevision,
  sectionKey,
  fields,
  initialValues,
  baseDraft,
  editable,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable) return;
    setLoading(true);
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    const section: Record<string, string> = {};
    for (const field of fields) {
      const value = data.get(field.name);
      if (typeof value === "string" && value.trim() !== "") section[field.name] = value.trim();
      else if (field.required) {
        setError(`${field.label} is required unless marked unknown elsewhere.`);
        setLoading(false);
        return;
      }
    }
    const draftContent = {
      ...baseDraft,
      [sectionKey]: section,
    };
    try {
      const response = await fetch(`/api/bomi/onboarding/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ draftContent, expectedRevision }),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "Save was refused. Reload and try again.");
        return;
      }
      setMessage("Draft saved. Submission is still separate from approval.");
      router.refresh();
    } catch {
      setError("Save could not be completed. No success is claimed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-[var(--bomi-muted)]">{description}</p>
      {!editable && (
        <p className="mt-3 text-sm" role="status">
          This session is not editable in its current status. Clarification may restore editing.
        </p>
      )}
      <form className="mt-4 grid gap-4" onSubmit={submit} aria-disabled={!editable}>
        {fields.map((field) => (
          <label key={field.name} className="grid gap-1 text-sm">
            <span>{field.label}</span>
            {field.type === "textarea" ? (
              <textarea
                name={field.name}
                className="min-h-24 rounded border px-3 py-2"
                defaultValue={initialValues[field.name] ?? ""}
                disabled={!editable}
              />
            ) : (
              <input
                name={field.name}
                className="rounded border px-3 py-2"
                defaultValue={initialValues[field.name] ?? ""}
                disabled={!editable}
              />
            )}
            {field.help ? (
              <span className="text-xs text-[var(--bomi-muted)]">{field.help}</span>
            ) : null}
          </label>
        ))}
        <button
          type="submit"
          className="w-fit rounded bg-[var(--bomi-ink)] px-4 py-2 text-[var(--bomi-paper)] disabled:opacity-50"
          disabled={!editable || loading}
        >
          {loading ? "Saving…" : "Save draft section"}
        </button>
      </form>
      {error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p
          className="mt-3 text-sm text-green-800"
          role="status"
          data-testid="draft-section-success"
        >
          {message}
        </p>
      ) : null}
    </section>
  );
}
