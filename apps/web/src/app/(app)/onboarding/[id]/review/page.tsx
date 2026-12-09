import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiForm } from "../../../../../components/ApiForm";
import { DataPanel } from "../../../../../components/DataPanel";
import { PageHeader } from "../../../../../components/PageHeader";
import { apiGet } from "../../../../../lib/api.server";
import {
  hasManageGrantsAtTenant,
  hasWorkflowOnScope,
} from "../../../../../lib/onboarding-permissions";
import { listPermissions } from "../../../../../lib/organisation.server";
import { revisionsToOptions } from "../../../../../lib/entity-options";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function OnboardingReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, submitted, reviews, audit, permissions, auth] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/submitted-revisions`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/reviews`),
    apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/audit`),
    listPermissions(),
    apiGet<{ userAccountId: string }>("/api/v1/auth/session"),
  ]);
  if (!session.ok) notFound();

  const row = session.data;
  const scopeType = String(row.scope_type ?? "tenant");
  const scopeId = row.scope_id == null ? null : String(row.scope_id);
  const perms = permissions.ok ? permissions.data : [];
  const canReview = hasWorkflowOnScope(perms, "workflow.approve", scopeType, scopeId);
  const canActivate = hasManageGrantsAtTenant(perms);
  const status = String(row.status ?? "");
  const own = auth.ok ? auth.data.userAccountId : "";
  const owner = String(row.owner_user_account_id ?? "");
  const revisionOpts = submitted.ok ? revisionsToOptions(submitted.data) : [];

  return (
    <main>
      <PageHeader
        title="Owner review"
        description={`Lifecycle: ${status}. Approve ≠ activate. Activation requires access.manage_grants at tenant root.`}
      />
      <p className="text-sm">
        <Link href={`/onboarding/${id}`} className="underline">
          Back to workspace
        </Link>
      </p>
      <DataPanel
        title="Submitted revisions awaiting review"
        result={submitted}
        columns={["revision_number", "submitted_by", "submitted_at"]}
        empty="No submitted revision is visible yet."
      />
      <DataPanel
        title="Review decisions"
        result={reviews}
        columns={["decision", "reviewer_user_account_id", "reason", "reviewed_at"]}
      />
      <DataPanel
        title="Audit trail (session)"
        result={audit}
        columns={["action", "object_type", "occurred_at"]}
      />
      {status === "approved" && canActivate ? (
        <ApiForm
          title="Activate business (canonical records)"
          description="Creates legal entity, business, location chain, F&B module, and bootstrap administrator grants from the approved draft."
          endpoint={`/api/bomi/onboarding/${id}/activate`}
          scope={false}
          fields={[]}
          hidden={{ expectedRevision: String(row.revision ?? 1) }}
          submitLabel="Activate"
          testId="onboarding-activate"
        />
      ) : status === "approved" ? (
        <p className="mt-4 text-sm text-[var(--bomi-muted)]" role="status">
          Session is approved but you do not hold `access.manage_grants` at tenant scope to activate.
        </p>
      ) : null}
      {!canReview ? (
        <p className="mt-4 text-sm text-[var(--bomi-muted)]" role="status">
          You do not hold `workflow.approve` at this onboarding scope. `access.manage_grants` is not
          required for review.
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm">
            Session owner: {owner}. Your actor: {own}. You must not review your own submission.
          </p>
          <ApiForm
            title="Approve submitted revision"
            endpoint={`/api/bomi/onboarding/${id}/approve`}
            scope={false}
            fields={[
              {
                name: "revisionId",
                label: "Submitted revision",
                required: true,
                type: "entity",
                entityOptions: revisionOpts,
              },
              { name: "reason", label: "Reason (optional for approve)", type: "textarea" },
            ]}
            submitLabel="Record approval"
            testId="onboarding-approve"
          />
          <ApiForm
            title="Reject submitted revision"
            endpoint={`/api/bomi/onboarding/${id}/reject`}
            scope={false}
            fields={[
              {
                name: "revisionId",
                label: "Submitted revision",
                required: true,
                type: "entity",
                entityOptions: revisionOpts,
              },
              { name: "reason", label: "Rejection reason", required: true, type: "textarea" },
            ]}
            submitLabel="Record rejection"
            testId="onboarding-reject"
          />
          <ApiForm
            title="Request clarification"
            endpoint={`/api/bomi/onboarding/${id}/request-clarification`}
            scope={false}
            fields={[
              {
                name: "revisionId",
                label: "Submitted revision",
                required: true,
                type: "entity",
                entityOptions: revisionOpts,
              },
              { name: "reason", label: "Clarification request", required: true, type: "textarea" },
            ]}
            submitLabel="Request clarification"
            testId="onboarding-clarify"
          />
        </>
      )}
    </main>
  );
}
