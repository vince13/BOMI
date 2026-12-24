import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiForm } from "../../../../components/ApiForm";
import { Callout } from "../../../../components/Callout";
import { ContentSection } from "../../../../components/ContentSection";
import { DataTable } from "../../../../components/DataTable";
import { OnboardingOwnerTransferForm } from "../../../../components/onboarding/OnboardingOwnerTransferForm";
import { OnboardingReferenceForm } from "../../../../components/OnboardingReferenceForm";
import { PageHeader } from "../../../../components/PageHeader";
import { RecordPanel } from "../../../../components/RecordPanel";
import { SurfaceCard } from "../../../../components/SurfaceCard";
import { apiGet } from "../../../../lib/api.server";
import {
  genericNameOptions,
  legalEntitiesToOptions,
  mergeActiveUserAccountOptions,
} from "../../../../lib/entity-options";
import {
  assessOnboardingDraft,
  onboardingSubmitChecks,
  readinessBlockedReason,
} from "../../../../lib/onboarding-draft-readiness";
import { formatDateTimeWithDisplay } from "../../../../lib/format";
import { draftBusiness, draftOwnerContact } from "../../../../lib/onboarding-session-display";
import { hasManageGrantsAtTenant, hasWorkflowOnScope } from "../../../../lib/onboarding-permissions";
import {
  buildCanonicalNameLookup,
  enrichOnboardingReferences,
  formatOnboardingScopeLabel,
} from "../../../../lib/onboarding-workspace-display";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import { loadOnboardingUserLabels } from "../../../../lib/onboarding-user-labels.server";
import { workflowActorLabel } from "../../../../lib/workflow-directory-labels";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export default async function OnboardingSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [
    session,
    sources,
    references,
    reviews,
    submitted,
    permissions,
    legalEntities,
    businesses,
    brands,
    branches,
    locations,
    authSession,
    members,
    ownerTransfers,
    nodes,
  ] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/sources`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/references`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/reviews`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/submitted-revisions`),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/organisation/legal-entities"),
    apiGet<JsonRecord[]>("/api/v1/organisation/businesses"),
    apiGet<JsonRecord[]>("/api/v1/organisation/brands"),
    apiGet<JsonRecord[]>("/api/v1/organisation/branches"),
    apiGet<JsonRecord[]>("/api/v1/organisation/locations"),
    apiGet<{ tenantId: string }>("/api/v1/auth/session"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/owner-transfers`),
    listNodes(),
  ]);
  const canonicalNames = buildCanonicalNameLookup([
    { type: "legal_entity", result: legalEntities },
    { type: "business", result: businesses },
    { type: "brand", result: brands },
    { type: "branch", result: branches },
    { type: "location", result: locations },
  ]);
  const legalOpts = legalEntities.ok ? legalEntitiesToOptions(legalEntities.data) : [];
  const referenceOptions = {
    organisation: legalOpts,
    legal_entity: legalOpts,
    business: businesses.ok ? genericNameOptions(businesses.data) : [],
    brand: brands.ok ? genericNameOptions(brands.data) : [],
    branch: branches.ok ? genericNameOptions(branches.data) : [],
    location: locations.ok ? genericNameOptions(locations.data) : [],
  };
  const tenantId = authSession.ok ? authSession.data.tenantId : undefined;
  if (!session.ok) notFound();

  const row = session.data;
  const status = String(row.status ?? "unknown");
  const revision = Number(row.revision ?? 1);
  const scopeType = String(row.scope_type ?? "tenant");
  const scopeId = row.scope_id == null ? null : String(row.scope_id);
  const editable = EDITABLE.has(status);
  const perms = permissions.ok ? permissions.data : [];
  const canSubmit = hasWorkflowOnScope(perms, "workflow.submit", scopeType, scopeId);
  const canReview = hasWorkflowOnScope(perms, "workflow.approve", scopeType, scopeId);
  const canTransferOwner = hasManageGrantsAtTenant(perms);
  const userLabels = await loadOnboardingUserLabels(perms);
  const directoryResult = canTransferOwner
    ? await apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts")
    : null;
  const userAccountOptions = mergeActiveUserAccountOptions(
    members.ok ? members.data : [],
    directoryResult?.ok ? directoryResult.data : [],
  );
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const readiness = assessOnboardingDraft(draft);
  const submitBlockedReason = readinessBlockedReason(readiness.missingForSubmit, "submit");
  const submitChecks = onboardingSubmitChecks(id, draft);
  const contact = draftOwnerContact(row);
  const businessDraft = draftBusiness(row);
  const hasBusinessDraft =
    Boolean(String(businessDraft.legalName ?? "").trim()) ||
    Boolean(String(businessDraft.operatingName ?? "").trim());
  const ownerTransferDisplay = {
    ok: true as const,
    data: (ownerTransfers.ok ? ownerTransfers.data : []).map((transfer) => ({
            ...transfer,
            previous_owner_label: workflowActorLabel(
              transfer.previous_owner_user_account_id,
              userLabels,
            ),
            new_owner_label: workflowActorLabel(transfer.new_owner_user_account_id, userLabels),
            changed_by_label: workflowActorLabel(transfer.changed_by_user_account_id, userLabels),
          })),
  };

  const submittedDisplay = submitted.ok
    ? {
        ok: true as const,
        data: submitted.data.map((row) => ({
          ...row,
          submitted_by_label: workflowActorLabel(row.submitted_by, userLabels),
        })),
      }
    : submitted;
  const reviewsDisplay = reviews.ok
    ? {
        ok: true as const,
        data: reviews.data.map((row) => ({
          ...row,
          reviewer_label: workflowActorLabel(row.reviewer_user_account_id, userLabels),
        })),
      }
    : reviews;
  const scopeLabel = formatOnboardingScopeLabel(scopeType, scopeId, nodes, canonicalNames);
  const updatedLabel = formatDateTimeWithDisplay(row.updated_at);
  const referencesDisplay = references.ok
    ? { ok: true as const, data: enrichOnboardingReferences(references.data, canonicalNames) }
    : references;
  const referencesDescription =
    status === "activated"
      ? "Live organisation records created at activation (legal entity through location). Manual links from before activation are listed too."
      : "Links to organisation records this session points at. After activation, BOMI adds rows for each created canonical record.";

  return (
    <main>
      <PageHeader
        title="Onboarding workspace"
        description={`Status: ${status} · revision ${revision}. This tab holds evidence, references, save/submit, and session-owner transfer – not the business name or address.`}
      />
      {!hasBusinessDraft && status !== "activated" ? (
        <Callout tone="info" title="Business details live on another tab">
          <p className="text-sm">
            Legal name, operating name, profile, and owner contact are edited under{" "}
            <Link href={`/onboarding/${id}/business`} className="font-medium text-[var(--bomi-copper)]">
              Business
            </Link>{" "}
            in the bar above (or step 1 in the setup checklist). The site name is under{" "}
            <Link href={`/onboarding/${id}/locations`} className="font-medium text-[var(--bomi-copper)]">
              Locations
            </Link>
            .
          </p>
        </Callout>
      ) : null}
      <SurfaceCard as="section" className="mb-8" aria-live="polite">
        <p className="text-sm">
          <span className="font-medium text-[var(--bomi-text-muted)]">Scope</span> {scopeLabel}
        </p>
        {status === "activated" ? (
          <Callout tone="success" title="Activated">
            Canonical business exists. Provision staff and grants under{" "}
            <Link href="/management" className="font-medium text-[var(--bomi-copper)]">
              Management
            </Link>
            .
          </Callout>
        ) : status === "approved" ? (
          <Callout tone="info" title="Approved">
            Run <strong>Activate</strong> on the Review tab (separate from approval).
          </Callout>
        ) : null}
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
          Last updated {updatedLabel}. Drafts may stay incomplete until you submit.
        </p>
      </SurfaceCard>

      {canTransferOwner && status !== "activated" && status !== "archived" ? (
        <RecordPanel
          title="Session owner (BOMI login for this draft)"
          description="Who may edit and submit this onboarding session in BOMI. This is not the business owner or CEO – set business contact on Business and the client’s BOMI administrator on People. Transfers are audited."
          className="mb-8"
        >
          <OnboardingOwnerTransferForm
            sessionId={id}
            expectedRevision={revision}
            userOptions={userAccountOptions}
            initialContact={{
              name: contact.name ?? "",
              email: contact.email ?? "",
              phone: contact.phone ?? "",
              note: contact.note ?? "",
            }}
          />
          <DataTable
            title="Owner transfer history"
            className="mt-0"
            result={ownerTransferDisplay}
            columns={[
              { key: "created_at", label: "When", format: "datetime" },
              { key: "previous_owner_label" },
              { key: "new_owner_label" },
              { key: "changed_by_label" },
              { key: "reason" },
            ]}
            empty="No owner transfers recorded for this session."
            searchable={false}
          />
        </RecordPanel>
      ) : null}

      <ContentSection title="History">
        <DataTable
          title="Sources"
          description="Notes on where information came from (documents, calls, third parties). Append-only audit of inputs."
          className="mt-0"
          result={sources}
          columns={[
            { key: "source_type", label: "Source type" },
            { key: "source_reference", label: "Reference" },
            { key: "created_at", label: "Recorded", format: "datetime" },
          ]}
        />
        <DataTable
          title="Canonical references"
          description={referencesDescription}
          className="mt-0"
          result={referencesDisplay}
          columns={[
            { key: "record_kind", label: "Record type" },
            { key: "canonical_name", label: "Canonical name" },
            { key: "link_status", label: "Link status" },
            { key: "notes", label: "Notes" },
            { key: "created_at", label: "Linked", format: "datetime" },
          ]}
          empty="No canonical links yet. After activation you should see legal entity, business, brand, branch, and location rows here."
        />
        <DataTable
          title="Submitted revisions"
          description="Each submit locks a revision for review. Compare revision numbers with review history."
          className="mt-0"
          result={submittedDisplay}
          columns={[
            { key: "revision_number" },
            { key: "submitted_by_label" },
            { key: "submitted_at", label: "Submitted", format: "datetime" },
          ]}
        />
        <DataTable
          title="Review history"
          description="Owner or delegate decisions on submitted revisions."
          className="mt-0"
          result={reviewsDisplay}
          columns={[
            { key: "decision" },
            { key: "reviewer_label" },
            { key: "revision_id" },
            { key: "reviewed_at", label: "Reviewed", format: "datetime" },
          ]}
        />
      </ContentSection>

      <RecordPanel
        title="Capture & submit"
        description="Save marks progress without submitting. Submit sends the current revision to reviewers – you need workflow.submit at this scope."
        className="mt-10"
      >
          {editable && canSubmit && !readiness.canSubmitForReview ? (
            <Callout tone="warn" title="Submit revision is waiting on saved draft fields">
              <p className="mb-3 text-sm">
                The button stays disabled until both items below are stored in the session draft (each
                tab needs <strong>Save draft section</strong>, not just typing in the box).
              </p>
              <ul className="grid gap-2 text-sm">
                {submitChecks.map((check) => (
                  <li key={check.label} className="flex gap-2">
                    <span aria-hidden>{check.met ? "✓" : "○"}</span>
                    <span>
                      <Link href={check.href} className="font-medium text-[var(--bomi-copper)]">
                        {check.label}
                      </Link>
                      {" — "}
                      {check.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </Callout>
          ) : null}
          {editable && canSubmit && (
            <>
              <Callout tone="info" title="Send to reviewers when ready">
                <p className="text-sm">
                  Use <strong>Submit revision</strong> so approvers (see the{" "}
                  <Link href={`/onboarding/${id}/review`} className="font-medium text-[var(--bomi-copper)]">
                    Review
                  </Link>{" "}
                  tab) receive a snapshot in <strong>Submitted revisions awaiting review</strong>.{" "}
                  <strong>Mark saved</strong> does not notify them.
                </p>
              </Callout>
              <ApiForm
                title="Submit for review"
                description="Creates the immutable snapshot reviewers approve. Requires legal name and proposed location name in the draft."
                endpoint={`/api/bomi/onboarding/${id}/submit`}
                scope={false}
                hidden={{ expectedRevision: String(revision) }}
                fields={[]}
                submitLabel="Submit revision"
                testId="onboarding-submit"
                submitGateEnabled={readiness.canSubmitForReview}
                submitGateReason={submitBlockedReason}
              />
              <ApiForm
                title="Save draft marker (optional)"
                description="Pauses with the current draft unchanged. Reviewers are not notified — use Submit revision when the business is ready for approval."
                endpoint={`/api/bomi/onboarding/${id}/save`}
                scope={false}
                hidden={{ expectedRevision: String(revision) }}
                fields={[]}
                submitLabel="Mark saved (same content)"
                testId="onboarding-save"
              />
            </>
          )}
          {!canSubmit ? (
            <Callout tone="warn" title="Cannot submit">
              <code className="text-xs">workflow.submit</code> at this scope is required to save or
              submit.
            </Callout>
          ) : null}
          <ApiForm
            title="Record information source"
            description="Add another provenance line whenever you learn something from a new place."
            endpoint={`/api/bomi/onboarding/${id}/sources`}
            scope={false}
            fields={[
              {
                name: "sourceType",
                label: "Source type",
                required: true,
                help: "e.g. document, website, phone call, advisor.",
              },
              {
                name: "sourceReference",
                label: "Source reference",
                type: "textarea",
                help: "Title, URL, file name, or other pointer – not uploaded file bytes.",
              },
              {
                name: "sourceSupplier",
                label: "Supplier / contact",
                type: "textarea",
                help: "Who provided the information, if relevant.",
              },
            ]}
            submitLabel="Append source"
            testId="onboarding-source"
          />
          <OnboardingReferenceForm
            endpoint={`/api/bomi/onboarding/${id}/references`}
            optionsByType={referenceOptions}
            tenantId={tenantId}
          />
      </RecordPanel>

      {canReview ? (
        <p className="mt-6 text-sm text-[var(--bomi-text-muted)]">
          Owner review actions live on the{" "}
          <Link href={`/onboarding/${id}/review`} className="font-medium text-[var(--bomi-copper)]">
            Review
          </Link>{" "}
          tab.
        </p>
      ) : null}
    </main>
  );
}