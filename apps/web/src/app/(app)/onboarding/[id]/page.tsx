import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiForm } from "../../../../components/ApiForm";
import { DataPanel } from "../../../../components/DataPanel";
import { PageHeader } from "../../../../components/PageHeader";
import { apiGet } from "../../../../lib/api.server";
import { hasWorkflowOnScope } from "../../../../lib/onboarding-permissions";
import { listPermissions } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export default async function OnboardingSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, sources, references, reviews, submitted, permissions] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/sources`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/references`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/reviews`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/submitted-revisions`),
    listPermissions(),
  ]);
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

  return (
    <main>
      <PageHeader
        title="Onboarding workspace"
        description={`Status: ${status}. Revision ${revision}. Owner ${String(row.owner_user_account_id)}.`}
      />
      <nav aria-label="Onboarding sections" className="mt-4 flex flex-wrap gap-3 text-sm">
        <Link href="/onboarding" className="underline">
          All sessions
        </Link>
        <Link href={`/onboarding/${id}/business`} className="underline">
          Business identity
        </Link>
        <Link href={`/onboarding/${id}/locations`} className="underline">
          Locations
        </Link>
        <Link href={`/onboarding/${id}/review`} className="underline">
          Review
        </Link>
      </nav>
      <section className="mt-6 rounded-xl border p-4 text-sm" aria-live="polite">
        <p>
          <strong>Scope:</strong> {scopeType}
          {scopeId ? ` · ${scopeId}` : " (tenant root)"}
        </p>
        <p className="mt-2">
          Last updated {String(row.updated_at)}. Incomplete information is allowed while the draft
          remains editable.
        </p>
      </section>
      {editable && canSubmit && (
        <ApiForm
          title="Save draft marker"
          endpoint={`/api/bomi/onboarding/${id}/save`}
          scope={false}
          hidden={{ expectedRevision: String(revision) }}
          fields={[]}
          submitLabel="Mark saved (same content)"
          testId="onboarding-save"
        />
      )}
      {editable && canSubmit && (
        <ApiForm
          title="Submit for review"
          endpoint={`/api/bomi/onboarding/${id}/submit`}
          scope={false}
          hidden={{ expectedRevision: String(revision) }}
          fields={[]}
          submitLabel="Submit revision"
          testId="onboarding-submit"
        />
      )}
      {!canSubmit && (
        <p className="mt-4 text-sm text-[var(--bomi-muted)]" role="status">
          `workflow.submit` at this scope is required to save or submit. Membership alone is not
          sufficient.
        </p>
      )}
      <ApiForm
        title="Record information source"
        endpoint={`/api/bomi/onboarding/${id}/sources`}
        scope={false}
        fields={[
          { name: "sourceType", label: "Source type", required: true },
          { name: "sourceReference", label: "Source reference", type: "textarea" },
          { name: "sourceSupplier", label: "Supplier / contact", type: "textarea" },
        ]}
        submitLabel="Append source"
        testId="onboarding-source"
      />
      <ApiForm
        title="Link canonical reference (read-only catalogue)"
        endpoint={`/api/bomi/onboarding/${id}/references`}
        scope={false}
        fields={[
          {
            name: "referenceType",
            label: "Reference type",
            type: "select",
            options: [
              "organisation",
              "tenant",
              "legal_entity",
              "business",
              "brand",
              "branch",
              "location",
            ],
            required: true,
          },
          { name: "referenceId", label: "Canonical UUID when resolved", type: "uuid" },
          {
            name: "referenceState",
            label: "State",
            type: "select",
            options: ["resolved", "unresolved", "unknown"],
            defaultValue: "resolved",
          },
          { name: "unresolvedDetail", label: "Unresolved detail", type: "textarea" },
        ]}
        submitLabel="Append reference"
        testId="onboarding-reference"
      />
      <DataPanel
        title="Sources"
        result={sources}
        columns={["source_type", "source_reference", "created_at"]}
      />
      <DataPanel
        title="Canonical references"
        result={references}
        columns={["reference_type", "reference_state", "reference_id", "created_at"]}
      />
      <DataPanel
        title="Submitted revisions"
        result={submitted}
        columns={["id", "revision_number", "submitted_by", "submitted_at"]}
      />
      <DataPanel
        title="Review history"
        result={reviews}
        columns={["decision", "reviewer_user_account_id", "revision_id", "reviewed_at"]}
      />
      {canReview ? (
        <p className="mt-4 text-sm">
          Use the{" "}
          <Link href={`/onboarding/${id}/review`} className="underline">
            review workspace
          </Link>{" "}
          for approve / reject / clarification actions.
        </p>
      ) : null}
    </main>
  );
}
