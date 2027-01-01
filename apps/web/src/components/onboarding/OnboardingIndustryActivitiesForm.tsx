"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { INDUSTRY_MODULE_OPTIONS } from "../../lib/access-admin.server";
import { FormCard } from "../FormCard";

const OPTIONS = INDUSTRY_MODULE_OPTIONS.map((option) => ({
  code: option.id,
  label: option.label,
}));

export function OnboardingIndustryActivitiesForm({
  sessionId,
  expectedRevision,
  baseDraft,
  editable,
  initialModules,
}: {
  sessionId: string;
  expectedRevision: number;
  baseDraft: Record<string, unknown>;
  editable: boolean;
  initialModules: readonly string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([...initialModules]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function toggle(code: string) {
    setSelected((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    );
  }

  async function save() {
    if (!editable) return;
    if (selected.length === 0) {
      setError("Select at least one business activity before activation.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    const activation = (baseDraft.activation as Record<string, unknown> | undefined) ?? {};
    const draftContent = {
      ...baseDraft,
      activation: {
        ...activation,
        industryModules: selected,
      },
    };
    try {
      const response = await fetch(`/api/bomi/onboarding/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({ draftContent, expectedRevision }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "Activities could not be saved.");
        return;
      }
      setMessage("Business activities saved in the activation draft.");
      router.refresh();
    } catch {
      setError("Save could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormCard
      title="Business activities (required for activation)"
      description="Choose the operational industry modules this business will run. Activation provisions module templates from this list only — nothing is implied from the business name."
      className="mt-8"
    >
      {!editable ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          This session is not editable in its current status.
        </p>
      ) : null}
      <fieldset className="grid gap-3" disabled={!editable || loading} data-testid="onboarding-activities-form">
        <legend className="sr-only">Industry modules</legend>
        {OPTIONS.map((option) => (
          <label key={option.code} className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={selected.includes(option.code)}
              onChange={() => toggle(option.code)}
              data-testid={`activity-checkbox-${option.code}`}
            />
            <span>
              <span className="font-medium text-[var(--bomi-ink)]">{option.label}</span>
              <span className="mt-0.5 block text-[var(--bomi-text-muted)]">
                Registers <code className="text-xs">{option.code}</code> for the new business.
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {editable ? (
        <button
          type="button"
          className="bomi-btn bomi-btn-primary mt-4"
          disabled={loading || selected.length === 0}
          onClick={save}
          data-testid="onboarding-activities-save"
        >
          {loading ? "Saving…" : "Save activities"}
        </button>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-[var(--bomi-danger)]" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]" role="status">
          {message}
        </p>
      ) : null}
    </FormCard>
  );
}