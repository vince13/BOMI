"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { EntityOption } from "../../lib/entity-options";
import { onboardingDraftSectionPersisted } from "../../lib/onboarding-draft-section";
import { FormCard } from "../FormCard";

export function OnboardingActivationDraftForm({
  sessionId,
  expectedRevision,
  baseDraft,
  initialBootstrapAdminUserAccountId,
  initialRoleNotes,
  userOptions,
  editable,
}: {
  sessionId: string;
  expectedRevision: number;
  baseDraft: Record<string, unknown>;
  initialBootstrapAdminUserAccountId: string;
  initialRoleNotes: string;
  userOptions: EntityOption[];
  editable: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [bootstrapId, setBootstrapId] = useState(initialBootstrapAdminUserAccountId);
  const [roleNotes, setRoleNotes] = useState(initialRoleNotes);
  const [editing, setEditing] = useState(
    () =>
      !(
        onboardingDraftSectionPersisted(baseDraft, "activation") &&
        Boolean(initialBootstrapAdminUserAccountId.trim())
      ),
  );

  const formLocked = editable && !editing;
  const fieldsDisabled = !editable || formLocked;
  const canSave = Boolean(bootstrapId.trim());

  useEffect(() => {
    if (!editing) {
      setBootstrapId(initialBootstrapAdminUserAccountId);
      setRoleNotes(initialRoleNotes);
    }
  }, [initialBootstrapAdminUserAccountId, initialRoleNotes, editing]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || formLocked) return;
    setLoading(true);
    setError("");
    setMessage("");
    const bootstrapAdminUserAccountId = bootstrapId.trim();
    const trimmedNotes = roleNotes.trim();
    if (!bootstrapAdminUserAccountId) {
      setError("Choose the client’s primary BOMI login (business administrator designate).");
      setLoading(false);
      return;
    }
    const activation = {
      ...((baseDraft.activation as Record<string, unknown> | undefined) ?? {}),
      bootstrapAdminUserAccountId,
      ...(trimmedNotes ? { roleNotes: trimmedNotes } : {}),
    };
    const draftContent = { ...baseDraft, activation };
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
      setMessage("Saved. This user receives bootstrap grants when the session is activated.");
      setEditing(false);
      router.refresh();
    } catch {
      setError("Save could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormCard
      title="Client BOMI administrator (post-activation)"
      description="The person who will run the business in BOMI day to day. They receive role templates at activation – not the TechMaloo staff member who clicks Activate. Must already have a tenant login."
    >
      {!editable ? (
        <p className="mb-3 text-sm text-[var(--bomi-text-muted)]">This session is no longer editable.</p>
      ) : null}
      {formLocked ? (
        <p className="mb-3 text-sm text-[var(--bomi-text-muted)]" role="status">
          Client admin choice is saved in the draft. Click <strong>Edit draft section</strong> to change
          it.
        </p>
      ) : null}
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm">
          <span className="font-medium">Designated client administrator</span>
          <select
            name="bootstrapAdminUserAccountId"
            className="bomi-input bomi-focus-ring mt-1 w-full disabled:cursor-not-allowed disabled:opacity-70"
            value={bootstrapId}
            onChange={(event) => setBootstrapId(event.target.value)}
            disabled={fieldsDisabled}
            required
          >
            <option value="" disabled>
              Select tenant member…
            </option>
            {userOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
                {opt.detail ? ` (${opt.detail})` : ""}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">
            Chairman or CEO permissions are applied later via role templates on the Management → Access
            page; note intended roles below for reviewers.
          </span>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Intended roles (draft note)</span>
          <textarea
            name="roleNotes"
            className="bomi-input bomi-focus-ring mt-1 w-full disabled:cursor-not-allowed disabled:opacity-70"
            rows={3}
            disabled={fieldsDisabled}
            value={roleNotes}
            onChange={(event) => setRoleNotes(event.target.value)}
            placeholder="e.g. Jane = CEO + business admin; Kwame = chairman (read-only review)."
          />
        </label>
        {editable && editing ? (
          <>
            {!canSave ? (
              <p className="text-xs text-[var(--bomi-text-muted)]" role="status">
                Choose a client administrator before saving.
              </p>
            ) : null}
            <button
              type="submit"
              disabled={loading || !canSave}
              className="bomi-btn-primary bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? "Saving…" : "Save draft section"}
            </button>
          </>
        ) : null}
        {editable && formLocked ? (
          <button
            type="button"
            className="bomi-btn-secondary bomi-focus-ring"
            onClick={() => {
              setMessage("");
              setError("");
              setEditing(true);
            }}
          >
            Edit draft section
          </button>
        ) : null}
        {error ? (
          <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="text-sm text-[var(--bomi-success,#2d6a4f)]" data-testid="draft-section-success">
            {message}
          </p>
        ) : null}
      </form>
    </FormCard>
  );
}