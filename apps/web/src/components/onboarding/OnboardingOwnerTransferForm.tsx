"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { EntityOption } from "../../lib/entity-options";

export function OnboardingOwnerTransferForm({
  sessionId,
  expectedRevision,
  userOptions,
  initialContact,
}: {
  sessionId: string;
  expectedRevision: number;
  userOptions: EntityOption[];
  initialContact: { name: string; email: string; phone: string; note: string };
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    const data = new FormData(event.currentTarget);
    const newOwnerUserAccountId = String(data.get("newOwnerUserAccountId") ?? "").trim();
    const reason = String(data.get("reason") ?? "").trim();
    if (!newOwnerUserAccountId || !reason) {
      setError("Choose a new owner and provide a reason.");
      setLoading(false);
      return;
    }
    const ownerContact = {
      name: String(data.get("contactName") ?? "").trim() || undefined,
      email: String(data.get("contactEmail") ?? "").trim() || undefined,
      phone: String(data.get("contactPhone") ?? "").trim() || undefined,
      note: String(data.get("contactNote") ?? "").trim() || undefined,
    };
    try {
      const response = await fetch(`/api/bomi/onboarding/${sessionId}/transfer-owner`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          newOwnerUserAccountId,
          reason,
          expectedRevision,
          ownerContact,
        }),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "Transfer was refused.");
        return;
      }
      setMessage("Owner updated. The transfer is recorded in history below.");
      router.refresh();
    } catch {
      setError("Transfer could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" data-testid="onboarding-owner-transfer">
      <p className="text-sm text-[var(--bomi-text-muted)]">
        For acquisitions or role changes: move the session login owner and update draft contact
        details. Requires <code className="text-xs">access.manage_grants</code> at tenant scope.
      </p>
      <label className="block text-sm">
        <span className="font-medium">New session owner (login)</span>
        <select
          name="newOwnerUserAccountId"
          className="bomi-input bomi-focus-ring mt-1 w-full"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Select an active member…
          </option>
          {userOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
              {opt.detail ? ` (${opt.detail})` : ""}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">
          Only active tenant logins are listed. Archived staff or suspended accounts appear again after
          they are restored in Management → People.
        </span>
      </label>
      <label className="block text-sm">
        <span className="font-medium">Reason for change</span>
        <textarea
          name="reason"
          className="bomi-input bomi-focus-ring mt-1 w-full"
          rows={3}
          required
          placeholder="e.g. Business acquired; new operating owner from 1 Mar 2026."
        />
      </label>
      <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] p-3">
        <legend className="px-1 text-sm font-semibold">Owner contact (draft)</legend>
        <p className="mb-2 text-xs text-[var(--bomi-text-muted)]">
          Stored in the session draft for reviewers – not verified identity.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            Name
            <input
              name="contactName"
              className="bomi-input bomi-focus-ring mt-1 w-full"
              defaultValue={initialContact.name}
            />
          </label>
          <label className="block text-sm">
            Email
            <input
              name="contactEmail"
              type="email"
              className="bomi-input bomi-focus-ring mt-1 w-full"
              defaultValue={initialContact.email}
            />
          </label>
          <label className="block text-sm">
            Phone
            <input
              name="contactPhone"
              className="bomi-input bomi-focus-ring mt-1 w-full"
              defaultValue={initialContact.phone}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            Note
            <textarea
              name="contactNote"
              className="bomi-input bomi-focus-ring mt-1 w-full"
              rows={2}
              defaultValue={initialContact.note}
            />
          </label>
        </div>
      </fieldset>
      <button type="submit" disabled={loading} className="bomi-btn-primary bomi-focus-ring">
        {loading ? "Saving…" : "Transfer owner & save contact"}
      </button>
      {error ? (
        <p className="text-sm text-[var(--bomi-danger,#9b2c2c)]" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-[var(--bomi-success,#2d6a4f)]">{message}</p> : null}
    </form>
  );
}