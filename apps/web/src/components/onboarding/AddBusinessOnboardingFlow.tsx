"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Callout } from "../Callout";
import { FormCard } from "../FormCard";

interface LegalEntityOption {
  id: string;
  name: string;
}

interface ExistingActivation {
  id: string;
  arrangement: "model_a" | "model_b";
  status: string;
  provisioned_tenant_id: string | null;
  onboarding_session_id: string | null;
  owner_confirmed_at: string | null;
}

export function AddBusinessOnboardingFlow({
  arrangement,
  currentTenantName,
  legalEntities,
  existingActivations,
  canInitiate,
}: {
  arrangement: "group" | "independent";
  currentTenantName: string;
  legalEntities: readonly LegalEntityOption[];
  existingActivations: readonly ExistingActivation[];
  canInitiate: boolean;
}) {
  const router = useRouter();
  const isGroup = arrangement === "group";

  const [legalEntityMode, setLegalEntityMode] = useState<"existing" | "new">(
    isGroup && legalEntities.length > 0 ? "existing" : "new",
  );
  const [existingLegalEntityId, setExistingLegalEntityId] = useState(
    legalEntities[0]?.id ?? "",
  );
  const [legalName, setLegalName] = useState("");
  const [operatingName, setOperatingName] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  // Track partial progress so retrying after an error never creates duplicate tenants/requests.
  const [activeRequestId, setActiveRequestId] = useState<string | null>(() => {
    const targetArrangement = isGroup ? "model_a" : "model_b";
    const reusable = existingActivations.find(
      (row) =>
        row.arrangement === targetArrangement &&
        !row.onboarding_session_id &&
        (row.status === "draft" || row.status === "awaiting_review" || row.status === "failed"),
    );
    return reusable?.id ?? null;
  });
  const [provisionedTenantId, setProvisionedTenantId] = useState<string | null>(null);

  if (!canInitiate) {
    return (
      <Callout tone="warn" title="Business activation authority required">
        <p className="text-sm">
          Initiating a {isGroup ? "group (Model A)" : "independent (Model B)"} business requires{" "}
          <code className="text-xs">shared.initiate_business_activation</code> at tenant scope.
          Contact your organisation owner or access administrator.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/businesses/add" className="font-medium text-[var(--bomi-copper)]">
            Back to Add a business
          </Link>
        </p>
      </Callout>
    );
  }

  async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-bomi-request": "1",
      },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string } & T;
    if (!res.ok) {
      throw new Error(data.message ?? `Request failed (${res.status}).`);
    }
    return data;
  }

  async function handleStart(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setStatusMessage("");

    const trimmedLegal = legalName.trim();
    const trimmedOperating = operatingName.trim();

    if (!confirmed) {
      setError("Confirm the organisational arrangement before continuing.");
      return;
    }

    if (isGroup) {
      if (legalEntityMode === "existing" && !existingLegalEntityId) {
        setError("Choose an existing legal entity or switch to creating a new legal entity.");
        return;
      }
      if (legalEntityMode === "new" && !trimmedLegal) {
        setError("Enter the registered legal name for the new legal entity.");
        return;
      }
      if (!trimmedOperating && legalEntityMode === "existing") {
        setError("Enter the operating business name.");
        return;
      }
    } else if (!trimmedLegal) {
      setError("Enter the legal name for the independent company.");
      return;
    }

    setBusy(true);
    try {
      let requestId = activeRequestId;
      if (!requestId) {
        setStatusMessage("Creating activation request…");
        const created = await postJson<{ id: string }>("/api/bomi/business-activations", {
          arrangement: isGroup ? "model_a" : "model_b",
        });
        requestId = created.id;
        setActiveRequestId(requestId);
      }

      setStatusMessage("Recording owner confirmation…");
      await postJson(`/api/bomi/business-activations/${requestId}/confirm-owner`, {});

      if (isGroup) {
        const selectedLe =
          legalEntityMode === "existing"
            ? legalEntities.find((le) => le.id === existingLegalEntityId)
            : undefined;
        const draftLegalName =
          legalEntityMode === "existing"
            ? (selectedLe?.name ?? trimmedLegal)
            : trimmedLegal;
        const draftOperatingName = trimmedOperating || draftLegalName;

        setStatusMessage("Creating group onboarding draft…");
        const session = await postJson<{ id: string }>("/api/bomi/onboarding", {
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            arrangement: "model_a",
            business: {
              legalName: draftLegalName,
              operatingName: draftOperatingName,
              ...(legalEntityMode === "existing" && existingLegalEntityId
                ? { existingLegalEntityId }
                : {}),
            },
          },
        });

        setStatusMessage("Linking onboarding draft to Model A activation request…");
        await postJson(`/api/bomi/business-activations/${requestId}/link-onboarding`, {
          onboardingSessionId: session.id,
        });

        router.push(`/onboarding/${session.id}/business`);
        router.refresh();
        return;
      }

      // Model B — independent tenant provisioning + tenant switch + first onboarding draft
      let targetTenantId = provisionedTenantId;
      if (!targetTenantId) {
        setStatusMessage("Provisioning independent organisation tenant…");
        const provisioned = await postJson<{ provisionedTenantId: string }>(
          `/api/bomi/business-activations/${requestId}/provision-independent`,
          { legalName: trimmedLegal },
        );
        targetTenantId = provisioned.provisionedTenantId;
        setProvisionedTenantId(targetTenantId);
      }

      setStatusMessage("Switching active session into the new independent organisation…");
      await postJson("/api/session/tenant", { tenantId: targetTenantId });

      setStatusMessage("Starting onboarding draft inside the independent organisation…");
      const session = await postJson<{ id: string }>("/api/bomi/onboarding", {
        scopeType: "tenant",
        scopeId: null,
        draftContent: {
          arrangement: "model_b",
          business: {
            legalName: trimmedLegal,
            operatingName: trimmedOperating || trimmedLegal,
          },
        },
      });

      router.push(`/onboarding/${session.id}/business`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Activation workflow could not be completed. Retry safely — completed steps will be reused.",
      );
      setStatusMessage("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <Callout
        tone="info"
        title={
          isGroup
            ? `Group arrangement (Model A) — inside ${currentTenantName}`
            : "Independent arrangement (Model B) — separate organisation tenant"
        }
      >
        <p className="text-sm leading-relaxed">
          {isGroup ? (
            <>
              <strong>Organisation (Tenant):</strong> stays <strong>{currentTenantName}</strong>.
              You can attach this new <strong>Operating Business</strong> to an existing{" "}
              <strong>Legal Entity</strong> or create a new legal entity at activation. Records,
              activities, and permissions remain isolated per operating business.
            </>
          ) : (
            <>
              BOMI will create a brand-new <strong>Organisation (Tenant)</strong> with its own
              security boundary, separate from <strong>{currentTenantName}</strong>. After
              provisioning, your session will switch into the new organisation so you can select
              business activities, complete onboarding, and activate its first legal entity and
              operating business.
            </>
          )}
        </p>
        <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
          Need the other arrangement?{" "}
          <Link href="/businesses/add" className="font-medium text-[var(--bomi-copper)]">
            Change arrangement
          </Link>
        </p>
      </Callout>

      <FormCard
        title={isGroup ? "Start group business onboarding" : "Provision independent organisation & start onboarding"}
        description="Next, you will complete Business details, choose Business activities (required before activation), set Locations and Client administrator, then submit for independent review."
      >
        <form className="grid gap-4" onSubmit={handleStart} data-testid="add-business-arrangement-form">
          {isGroup ? (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium text-[var(--bomi-ink)]">
                Legal entity relationship
              </legend>
              {legalEntities.length > 0 ? (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="legalEntityMode"
                    value="existing"
                    checked={legalEntityMode === "existing"}
                    onChange={() => setLegalEntityMode("existing")}
                    disabled={busy}
                  />
                  <span>
                    <strong className="font-medium">Use an existing legal entity</strong> — add
                    another operating business under an existing registered company in{" "}
                    {currentTenantName}.
                  </span>
                </label>
              ) : null}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="legalEntityMode"
                  value="new"
                  checked={legalEntityMode === "new"}
                  onChange={() => setLegalEntityMode("new")}
                  disabled={busy}
                />
                <span>
                  <strong className="font-medium">Create a new legal entity at activation</strong> —
                  register a separate subsidiary/legal company under {currentTenantName}.
                </span>
              </label>
            </fieldset>
          ) : null}

          {isGroup && legalEntityMode === "existing" && legalEntities.length > 0 ? (
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">Existing legal entity</span>
              <select
                className="bomi-input bomi-focus-ring"
                value={existingLegalEntityId}
                onChange={(event) => setExistingLegalEntityId(event.target.value)}
                disabled={busy}
                data-testid="existing-legal-entity-select"
              >
                {legalEntities.map((le) => (
                  <option key={le.id} value={le.id}>
                    {le.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[var(--bomi-text-muted)]">
                The new operating business will belong to this registered legal entity.
              </span>
            </label>
          ) : (
            <label className="grid gap-1 text-sm">
              <span className="font-medium text-[var(--bomi-ink)]">
                {isGroup ? "New legal entity registered name" : "Independent organisation / legal name"}
              </span>
              <input
                type="text"
                required
                maxLength={200}
                className="bomi-input bomi-focus-ring"
                placeholder="e.g. Acme Construction Ltd"
                value={legalName}
                onChange={(event) => setLegalName(event.target.value)}
                disabled={busy}
                data-testid="arrangement-legal-name"
              />
              <span className="text-xs text-[var(--bomi-text-muted)]">
                Registered or contractual legal name. Can be refined before activation and edited
                by tenant admins afterwards.
              </span>
            </label>
          )}

          <label className="grid gap-1 text-sm">
            <span className="font-medium text-[var(--bomi-ink)]">
              Operating business name {isGroup && legalEntityMode === "existing" ? "(required)" : "(optional)"}
            </span>
            <input
              type="text"
              maxLength={200}
              required={isGroup && legalEntityMode === "existing"}
              className="bomi-input bomi-focus-ring"
              placeholder="e.g. Acme Civil Works"
              value={operatingName}
              onChange={(event) => setOperatingName(event.target.value)}
              disabled={busy}
              data-testid="arrangement-operating-name"
            />
            <span className="text-xs text-[var(--bomi-text-muted)]">
              Day-to-day trading name of this operating business (distinct from its legal entity
              and public storefront branding). Defaults to the legal name if left blank.
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              disabled={busy}
              data-testid="arrangement-owner-confirm"
            />
            <span>
              {isGroup
                ? `I confirm I am initiating a new Model A operating business within ${currentTenantName}.`
                : `I confirm I am provisioning an independent Model B organisation tenant separate from ${currentTenantName}.`}
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="bomi-btn-primary"
              disabled={busy || !confirmed}
              data-testid="arrangement-start-submit"
            >
              {busy
                ? statusMessage || "Working…"
                : isGroup
                  ? "Confirm & start group onboarding"
                  : "Provision independent organisation & continue"}
            </button>
            <Link href="/businesses/add" className="text-sm text-[var(--bomi-text-muted)]">
              Cancel
            </Link>
          </div>

          {statusMessage && busy ? (
            <p className="text-xs text-[var(--bomi-text-muted)]" role="status">
              {statusMessage}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-[var(--bomi-danger)]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </FormCard>
    </div>
  );
}
