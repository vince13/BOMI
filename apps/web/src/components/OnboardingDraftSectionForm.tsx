"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onboardingDraftSectionPersisted } from "../lib/onboarding-draft-section";
import { FormCard } from "./FormCard";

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
  const [values, setValues] = useState(initialValues);
  const [editing, setEditing] = useState(
    () => !onboardingDraftSectionPersisted(baseDraft, sectionKey),
  );

  const formLocked = editable && !editing;
  const fieldsDisabled = !editable || formLocked;

  useEffect(() => {
    if (!editing) setValues(initialValues);
  }, [initialValues, editing]);

  const missingRequired = fields.some(
    (field) => field.required && !String(values[field.name] ?? "").trim(),
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || formLocked) return;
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
    const priorSection =
      typeof baseDraft[sectionKey] === "object" && baseDraft[sectionKey] !== null
        ? (baseDraft[sectionKey] as Record<string, unknown>)
        : {};
    const managedKeys = new Set(fields.map((field) => field.name));
    const preserved: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(priorSection)) {
      if (!managedKeys.has(key)) preserved[key] = value;
    }
    const draftContent = {
      ...baseDraft,
      [sectionKey]: { ...preserved, ...section },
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
      setEditing(false);
      router.refresh();
    } catch {
      setError("Save could not be completed. No success is claimed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormCard title={title} description={description} className="mt-8">
      {!editable ? (
        <p className="text-sm text-[var(--bomi-text-muted)]" role="status">
          This session is not editable in its current status. Clarification may restore editing.
        </p>
      ) : null}
      {formLocked ? (
        <p className="mb-3 text-sm text-[var(--bomi-text-muted)]" role="status">
          This section is saved in the draft. Click <strong>Edit draft section</strong> to change it.
        </p>
      ) : null}
      <form className="grid gap-4" onSubmit={submit} aria-disabled={fieldsDisabled}>
        {fields.map((field) => (
          <label key={field.name} className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">{field.label}</span>
            {field.type === "textarea" ? (
              <textarea
                name={field.name}
                className="bomi-input bomi-focus-ring min-h-24 disabled:cursor-not-allowed disabled:opacity-70"
                value={values[field.name] ?? ""}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                disabled={fieldsDisabled}
                readOnly={formLocked}
              />
            ) : (
              <input
                name={field.name}
                className="bomi-input bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-70"
                value={values[field.name] ?? ""}
                onChange={(event) =>
                  setValues((current) => ({ ...current, [field.name]: event.target.value }))
                }
                disabled={fieldsDisabled}
                readOnly={formLocked}
              />
            )}
            {field.help ? (
              <span className="text-xs text-[var(--bomi-text-muted)]">{field.help}</span>
            ) : null}
          </label>
        ))}
        {missingRequired && editable && editing ? (
          <p className="text-xs text-[var(--bomi-text-muted)]" role="status">
            Fill required fields before saving this section.
          </p>
        ) : null}
        {editable && editing ? (
          <button
            type="submit"
            className="bomi-btn-primary w-fit disabled:cursor-not-allowed disabled:opacity-45"
            disabled={loading || missingRequired}
          >
            {loading ? "Saving…" : "Save draft section"}
          </button>
        ) : null}
        {editable && formLocked ? (
          <button
            type="button"
            className="bomi-btn-secondary bomi-focus-ring w-fit"
            onClick={() => {
              setMessage("");
              setError("");
              setEditing(true);
            }}
          >
            Edit draft section
          </button>
        ) : null}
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
    </FormCard>
  );
}