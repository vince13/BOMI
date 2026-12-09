"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import { EntityPicker } from "./EntityPicker";

const REFERENCE_TYPES = [
  "organisation",
  "tenant",
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
] as const;

type ReferenceType = (typeof REFERENCE_TYPES)[number];

export function OnboardingReferenceForm({
  endpoint,
  optionsByType,
  tenantId,
}: {
  endpoint: string;
  optionsByType: Partial<Record<ReferenceType, readonly EntityOption[]>>;
  tenantId?: string;
}) {
  const router = useRouter();
  const [referenceType, setReferenceType] = useState<ReferenceType>("legal_entity");
  const [referenceState, setReferenceState] = useState("resolved");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const entityOptions = useMemo(() => {
    if (referenceType === "tenant" && tenantId) {
      return [{ id: tenantId, label: "Current tenant", detail: tenantId }];
    }
    return optionsByType[referenceType] ?? [];
  }, [optionsByType, referenceType, tenantId]);

  const needsEntity = referenceState === "resolved";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const body: Record<string, unknown> = {
      referenceType: data.get("referenceType"),
      referenceState: data.get("referenceState"),
      unresolvedDetail: data.get("unresolvedDetail") || undefined,
    };
    if (needsEntity) {
      body.referenceId = data.get("referenceId");
    }
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(result.message ?? "Reference was not recorded.");
        return;
      }
      form.reset();
      setReferenceState("resolved");
      router.refresh();
    } catch {
      setError("Reference service is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-lg font-semibold">Link canonical reference (read-only catalogue)</h2>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <label className="block text-sm font-medium">
          Reference type
          <select
            name="referenceType"
            required
            value={referenceType}
            onChange={(e) => setReferenceType(e.target.value as ReferenceType)}
            className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
          >
            {REFERENCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          State
          <select
            name="referenceState"
            value={referenceState}
            onChange={(e) => setReferenceState(e.target.value)}
            className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
          >
            <option value="resolved">resolved</option>
            <option value="unresolved">unresolved</option>
            <option value="unknown">unknown</option>
          </select>
        </label>
        {needsEntity ? (
          entityOptions.length > 0 ? (
            <EntityPicker
              id="onboarding-reference-id"
              name="referenceId"
              label="Catalogue record"
              required
              options={entityOptions}
              help="Search by name — IDs are never typed for operators."
            />
          ) : (
            <p role="status" className="text-sm text-[var(--bomi-text-muted)]">
              No {referenceType.replace("_", " ")} records are visible for this tenant. Choose
              unresolved state or create catalogue records under Management / Organisation first.
            </p>
          )
        ) : null}
        {!needsEntity ? (
          <label className="block text-sm font-medium">
            Unresolved detail
            <textarea
              name="unresolvedDetail"
              className="mt-1 min-h-20 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
            />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-900">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading || (needsEntity && entityOptions.length === 0)}
          className="rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? "Saving…" : "Append reference"}
        </button>
      </form>
    </section>
  );
}