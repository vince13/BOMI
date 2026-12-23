"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import { EntityPicker } from "./EntityPicker";
import { FormCard } from "./FormCard";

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

const TYPE_LABELS: Record<ReferenceType, { label: string; help: string }> = {
  organisation: {
    label: "Organisation (legacy)",
    help: "Rare – use legal entity or business for new work.",
  },
  tenant: {
    label: "Tenant (your BOMI customer account)",
    help: "The whole TechMaloo / client tenant when the link is tenant-wide.",
  },
  legal_entity: {
    label: "Legal entity",
    help: "Registered company or legal wrapper already in BOMI.",
  },
  business: {
    label: "Business",
    help: "Operating business unit already in BOMI (may differ from legal name).",
  },
  brand: {
    label: "Brand",
    help: "Customer-facing brand record under a business.",
  },
  branch: {
    label: "Branch",
    help: "Branch or division under a brand.",
  },
  location: {
    label: "Location",
    help: "Physical site (shop, kitchen, warehouse) already in BOMI.",
  },
};

const STATE_LABELS: Record<string, { label: string; help: string }> = {
  resolved: {
    label: "Found in BOMI",
    help: "You can pick the exact live record below. Use this when the business or site already exists.",
  },
  unresolved: {
    label: "Not in BOMI yet",
    help: "You know what it should link to but the record does not exist yet. Describe it in the note field.",
  },
  unknown: {
    label: "Unclear",
    help: "Reviewers should treat the link as uncertain until more evidence arrives.",
  },
};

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
  const typeMeta = TYPE_LABELS[referenceType];
  const stateMeta = STATE_LABELS[referenceState] ?? STATE_LABELS.resolved;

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
    <FormCard
      title="Link to an existing BOMI record"
      description="Optional. Use this when onboarding relates to organisation data that already lives in BOMI (for example adding a brand to an existing business). For a brand-new client, fill Business and Locations instead – activation creates the records. “Canonical” here means the real, live row in the database, not draft text."
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <label className="block text-sm">
          <span className="font-medium">What kind of record?</span>
          <select
            name="referenceType"
            required
            value={referenceType}
            onChange={(e) => setReferenceType(e.target.value as ReferenceType)}
            className="bomi-input bomi-focus-ring mt-1 w-full"
          >
            {REFERENCE_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type].label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">{typeMeta.help}</span>
        </label>
        <label className="block text-sm">
          <span className="font-medium">Link status</span>
          <select
            name="referenceState"
            value={referenceState}
            onChange={(e) => setReferenceState(e.target.value)}
            className="bomi-input bomi-focus-ring mt-1 w-full"
          >
            {Object.entries(STATE_LABELS).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">{stateMeta.help}</span>
        </label>
        {needsEntity ? (
          entityOptions.length > 0 ? (
            <EntityPicker
              id="onboarding-reference-id"
              name="referenceId"
              label="Pick the live record"
              required
              options={entityOptions}
              help="Search by name. This attaches the onboarding session to that catalogue row for reviewers."
            />
          ) : (
            <p role="status" className="text-sm text-[var(--bomi-text-muted)]">
              No {typeMeta.label.toLowerCase()} records are visible. Choose “Not in BOMI yet” and describe
              what you expect, or create the catalogue record outside onboarding first.
            </p>
          )
        ) : null}
        {!needsEntity ? (
          <label className="block text-sm">
            <span className="font-medium">What should this link to?</span>
            <textarea
              name="unresolvedDetail"
              className="bomi-input bomi-focus-ring mt-1 min-h-20 w-full"
              placeholder="e.g. Will attach to Acme Ltd legal entity once Companies House confirmation arrives."
            />
            <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">
              Free text for reviewers – not a substitute for the Business tab draft.
            </span>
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
          className="bomi-btn-primary bomi-focus-ring"
        >
          {loading ? "Saving…" : "Save link"}
        </button>
      </form>
    </FormCard>
  );
}