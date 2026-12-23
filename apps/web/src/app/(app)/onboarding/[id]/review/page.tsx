import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiForm } from "../../../../../components/ApiForm";
import { Callout } from "../../../../../components/Callout";
import { ContentSection } from "../../../../../components/ContentSection";
import { DataPanel } from "../../../../../components/DataPanel";
import { PageHeader } from "../../../../../components/PageHeader";
import { RecordPanel } from "../../../../../components/RecordPanel";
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
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const bootstrapId = String(
    (draft.activation as Record<string, unknown> | undefined)?.bootstrapAdminUserAccountId ?? "",
  ).trim();
  const revisionOpts = submitted.ok ? revisionsToOptions(submitted.data) : [];

  return (
    <main>
      <PageHeader
        title="Owner review"
        description={`Lifecycle: ${status}. Approve ≠ activate. Activation requires access.manage_grants at tenant root.`}
      />

      <ContentSection title="Submission history">
        <DataPanel
          title="Submitted revisions awaiting review"
          className="mt-0"
          result={submitted}
          columns={["revision_number", "submitted_by", "submitted_at"]}
          empty="No submitted revision is visible yet."
        />
        <DataPanel
          title="Review decisions"
          className="mt-0"
          result={reviews}
          columns={["decision", "reviewer_user_account_id", "reason", "reviewed_at"]}
        />
        <DataPanel
          title="Audit trail (session)"
          className="mt-0"
          result={audit}
          columns={["action", "object_type", "occurred_at"]}
        />
      </ContentSection>

      <RecordPanel
        title="Decisions & activation"
        description="Review actions are separate from canonical activation."
        className="mt-10"
      >
        {status === "approved" && canActivate && !bootstrapId ? (
          <Callout tone="warn" title="Client administrator required">
            Set{" "}
            <Link href={`/onboarding/${id}/people`} className="font-medium text-[var(--bomi-copper)]">
              People → designated client administrator
            </Link>{" "}
            before activation. Activation must not run under your BOMI staff login as the business owner.
          </Callout>
        ) : null}
        {status === "approved" && canActivate && bootstrapId ? (
          <ApiForm
            title="Activate business (canonical records)"
            description="Creates legal entity, business, location chain, and F&B module. Grants and canonical org ownership go to the client administrator from the People step (not the activator)."
            endpoint={`/api/bomi/onboarding/${id}/activate`}
            scope={false}
            fields={[]}
            hidden={{ expectedRevision: String(row.revision ?? 1) }}
            submitLabel="Activate"
            testId="onboarding-activate"
          />
        ) : status === "approved" ? (
          <Callout tone="warn" title="Cannot activate">
            Session is approved but you do not hold <code className="text-xs">access.manage_grants</code> at
            tenant scope.
          </Callout>
        ) : null}
        {!canReview ? (
          <Callout tone="info" title="Read-only reviewer">
            You do not hold <code className="text-xs">workflow.approve</code> at this onboarding scope.{" "}
            <code className="text-xs">access.manage_grants</code> is not required for review.
          </Callout>
        ) : (
          <>
            <p className="text-sm text-[var(--bomi-text-muted)]">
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
      </RecordPanel>
    </main>
  );
}