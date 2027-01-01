import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiForm } from "../../../../../components/ApiForm";
import { Callout } from "../../../../../components/Callout";
import { ContentSection } from "../../../../../components/ContentSection";
import { DataPanel } from "../../../../../components/DataPanel";
import { PageHeader } from "../../../../../components/PageHeader";
import { RecordPanel } from "../../../../../components/RecordPanel";
import { apiGet } from "../../../../../lib/api.server";
import { submittedRevisionsToSelectOptions } from "../../../../../lib/entity-options";
import {
  assessOnboardingDraft,
  readinessBlockedReason,
} from "../../../../../lib/onboarding-draft-readiness";
import { onboardingBusinessLabel } from "../../../../../lib/onboarding-session-display";
import {
  canActivateOnboardingSession,
  hasWorkflowOnScope,
  type LinkedBusinessActivationSummary,
} from "../../../../../lib/onboarding-permissions";
import {
  onboardingReviewDecisionsOpen,
} from "../../../../../lib/onboarding-review-status";
import { loadOnboardingUserLabels } from "../../../../../lib/onboarding-user-labels.server";
import { listNodes, listPermissions } from "../../../../../lib/organisation.server";
import { workflowActorLabel } from "../../../../../lib/workflow-directory-labels";
import type { JsonRecord } from "../../../../../lib/records";
import { OnboardingIndustryActivitiesForm } from "../../../../../components/onboarding/OnboardingIndustryActivitiesForm";

export const dynamic = "force-dynamic";

function latestSubmittedRow(rows: JsonRecord[]): JsonRecord | undefined {
  if (rows.length === 0) return undefined;
  return [...rows].sort(
    (a, b) => Number(b.revision_number ?? 0) - Number(a.revision_number ?? 0),
  )[0];
}

export default async function OnboardingReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, submitted, reviews, audit, eligibleReviewers, permissions, auth, nodes] =
    await Promise.all([
      apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
      apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/submitted-revisions`),
      apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/reviews`),
      apiGet<JsonRecord[]>(`/api/v1/onboarding/${id}/audit`),
      apiGet<
        Array<{
          userAccountId: string;
          displayLabel: string;
          email: string | null;
          grantScope: string;
          canRecordDecision: boolean;
          exclusionReason: string | null;
        }>
      >(`/api/v1/onboarding/${id}/eligible-reviewers`),
      listPermissions(),
      apiGet<{ userAccountId: string }>("/api/v1/auth/session"),
      listNodes(),
    ]);
  if (!session.ok) notFound();

  const row = session.data;
  const scopeType = String(row.scope_type ?? "tenant");
  const scopeId = row.scope_id == null ? null : String(row.scope_id);
  const perms = permissions.ok ? permissions.data : [];
  const own = auth.ok ? auth.data.userAccountId : "";
  const linkedActivation =
    (row.business_activation as LinkedBusinessActivationSummary | null | undefined) ?? null;
  const canReview = hasWorkflowOnScope(perms, "workflow.approve", scopeType, scopeId);
  const canActivate = canActivateOnboardingSession(perms, {
    ownUserAccountId: own,
    linkedActivation,
  });
  const status = String(row.status ?? "");
  const owner = String(row.owner_user_account_id ?? "");
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const draftBusiness = (draft.business as Record<string, unknown> | undefined) ?? {};
  const selectedActivities = Array.isArray(
    (draft.activation as Record<string, unknown> | undefined)?.industryModules,
  )
    ? ((draft.activation as Record<string, unknown>).industryModules as unknown[]).map((value) =>
        String(value),
      )
    : [];
  const arrangementLabel =
    linkedActivation?.arrangement === "model_a" || draft.arrangement === "model_a"
      ? "Existing group (Model A)"
      : draft.arrangement === "model_b"
        ? "Independent company (Model B)"
        : "Standard tenant onboarding";
  const readiness = assessOnboardingDraft(draft);
  const activateBlockedReason = readinessBlockedReason(readiness.missingForActivate, "activate");
  const userLabels = await loadOnboardingUserLabels(perms);
  const label = (id: unknown) => workflowActorLabel(id, userLabels);
  const businessLabel = onboardingBusinessLabel(row, nodes);
  const submittedRows =
    submitted.ok && Array.isArray(submitted.data) ? submitted.data : [];
  const submittedShapeError =
    submitted.ok && !Array.isArray(submitted.data)
      ? "Submitted revisions response was malformed. Reload or contact support."
      : "";
  const revisionSelectOptions = submittedRevisionsToSelectOptions(submittedRows, label);
  const hasSubmittedRevision = revisionSelectOptions.length > 0;
  const defaultRevisionId = revisionSelectOptions[0]?.value ?? "";
  const latest = latestSubmittedRow(submittedRows);
  const latestSubmitter = latest ? String(latest.submitted_by ?? "") : "";
  const isSessionOwner = Boolean(own && owner && own === owner);
  const isLatestSubmitter = Boolean(own && latestSubmitter && own === latestSubmitter);
  const blockedSelfReview = isSessionOwner || isLatestSubmitter;

  const submittedDisplay = submitted.ok
    ? {
        ok: true as const,
        data: submittedRows.map((rev) => ({
          ...rev,
          submitted_by_label: label(rev.submitted_by),
        })),
      }
    : submitted;
  const reviewsDisplay = reviews.ok
    ? {
        ok: true as const,
        data: reviews.data.map((rev) => ({
          ...rev,
          reviewer_label: label(rev.reviewer_user_account_id),
        })),
      }
    : reviews;

  const approverRows =
    eligibleReviewers.ok && Array.isArray(eligibleReviewers.data)
      ? eligibleReviewers.data.map((person) => ({
          name: person.displayLabel,
          email: person.email ?? "–",
          can_approve: person.canRecordDecision ? "Yes" : "No",
          grant:
            person.grantScope === "tenant" ? "Tenant-wide Decide workflow" : "At session scope",
          note: person.exclusionReason ?? (person.canRecordDecision ? "May record approval" : "–"),
        }))
      : [];
  const qualifiedApproverCount = approverRows.filter((row) => row.can_approve === "Yes").length;

  const reviewDecisionsOpen = onboardingReviewDecisionsOpen(status);
  const canRecordDecision =
    canReview && reviewDecisionsOpen && hasSubmittedRevision && !blockedSelfReview;
  const decisionBlockedReason = !canReview
    ? ""
    : !reviewDecisionsOpen
      ? status === "activated"
        ? "This session is activated — the company is live. Review is closed; see submission history and audit below."
        : status === "approved"
          ? "Session is approved and waiting for activation. New approve/reject/clarification decisions are not accepted."
          : status === "rejected"
            ? "Session was rejected. The drafter must restart editing and submit a new revision before review reopens."
            : `Session status is ${status.replaceAll("_", " ")} — review decisions are not accepted in this state.`
      : !hasSubmittedRevision
        ? "Nothing has been submitted for review yet. Ask the drafter to use Submit revision on Workspace."
        : isSessionOwner
          ? "Session owners cannot approve their own onboarding session. A different user with workflow.approve must record the decision."
          : isLatestSubmitter
            ? "You cannot approve a revision you submitted. Ask another approver."
            : "";

  return (
    <main>
      <PageHeader
        title="Owner review"
        description={`${businessLabel} · status ${status.replaceAll("_", " ")}. Approve records a decision on a submitted snapshot; Activate (below) creates live organisation records only after approval.`}
      />

      {["draft", "in_progress", "saved", "clarification_required"].includes(status) ? (
        <Callout tone="warn" title={`Session status: ${status.replaceAll("_", " ")} — not submitted for review`}>
          <p className="text-sm">
            Qualified approvers (e.g. Vincent) cannot decide until the drafter creates a{" "}
            <strong>submitted revision</strong>. Session owner{" "}
            <strong>{label(owner)}</strong> must open{" "}
            <Link href={`/onboarding/${id}`} className="font-medium text-[var(--bomi-copper)]">
              Workspace
            </Link>{" "}
            and click <strong>Submit revision</strong> after Business, Locations, and Client admin are
            complete. <strong>Mark saved</strong> only records progress — it does not appear in the table
            below and does not notify reviewers.
          </p>
        </Callout>
      ) : null}

      {status === "activated" ? (
        <Callout tone="success" title="Activated — review closed">
          <p className="text-sm">
            Canonical organisation records were created at activation. This tab keeps the submission and
            decision history for audit only — you cannot record new approvals, rejections, or clarification
            requests. Manage the live business under{" "}
            <Link href="/management" className="font-medium text-[var(--bomi-copper)]">
              Management
            </Link>{" "}
            and{" "}
            <Link href={`/onboarding/${id}`} className="font-medium text-[var(--bomi-copper)]">
              Workspace
            </Link>{" "}
            (canonical references).
          </p>
        </Callout>
      ) : status === "approved" ? (
        <Callout tone="info" title="Approved — awaiting activation">
          <p className="text-sm">
            Review is complete. Only a user with <code className="text-xs">access.manage_grants</code>{" "}
            should run <strong>Activate</strong> below (if not already done). Approve/reject/clarification
            forms are disabled after approval.
          </p>
        </Callout>
      ) : null}

      <ContentSection title="Who submitted and who may approve">
        <Callout tone="info" title="Routing this review">
          <p className="text-sm">
            {latestSubmitter ? (
              <>
                Latest submitter: <strong>{label(latestSubmitter)}</strong>
                {latest?.submitted_at
                  ? ` · ${String(latest.submitted_at).slice(0, 16).replace("T", " ")}`
                  : ""}
                . They cannot approve their own submission. Session owner{" "}
                <strong>{label(owner)}</strong> also cannot approve (implementation admin is
                separate from independent review).
              </>
            ) : (
              <>
                No submitted snapshot yet. After submit, this panel lists who holds{" "}
                <code className="text-xs">workflow.approve</code> and may authorize the business.
              </>
            )}
          </p>
        </Callout>
        {!eligibleReviewers.ok ? (
          <Callout tone="warn" title="Approver directory unavailable">
            {eligibleReviewers.message}
          </Callout>
        ) : (
          <DataPanel
            title="Qualified approvers (read-only directory)"
            description={`People with Decide workflow (workflow.approve) at this session’s scope or tenant root. ${qualifiedApproverCount} can record a decision. Grant more approvers under Management → Access if this list is empty.`}
            className="mt-4"
            result={{ ok: true as const, data: approverRows }}
            columns={[
              { key: "name", label: "Name" },
              { key: "email", label: "Email" },
              { key: "can_approve", label: "Can approve?" },
              { key: "grant", label: "Grant" },
              { key: "note", label: "Note" },
            ]}
            empty="No workflow.approve grants match this onboarding scope. Ask an access administrator to assign Decide workflow at tenant level or at this organisation node."
          />
        )}
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
          After approval, a user with <code className="text-xs">access.manage_grants</code> runs{" "}
          <strong>Activate</strong> below to create live company records.
        </p>
      </ContentSection>

      <ContentSection title="Submission history">
        {!submitted.ok ? (
          <Callout tone="warn" title="Submitted revisions could not be loaded">
            {submitted.message} Ensure you hold <code className="text-xs">workflow.approve</code> or{" "}
            <code className="text-xs">workflow.submit</code> at this session&apos;s scope (tenant-root
            grants count for child scopes).
          </Callout>
        ) : null}
        {submittedShapeError ? (
          <Callout tone="warn" title="Submitted revisions response error">
            {submittedShapeError}
          </Callout>
        ) : null}
        {submitted.ok &&
        submittedRows.length === 0 &&
        ["submitted", "under_validation", "verified", "reviewed", "approved", "rejected"].includes(
          status,
        ) ? (
          <Callout tone="warn" title="No submitted snapshot found">
            Session status is <strong>{status.replaceAll("_", " ")}</strong> but no submitted revision
            row is visible. The drafter may need to submit again from Workspace, or a deploy/database
            patch may be required.
          </Callout>
        ) : null}
        <DataPanel
          title="Submitted revisions awaiting review"
          description="Each row is an immutable snapshot of the draft at submit time. Approvals always target one of these rows – not the company name in the session header alone."
          className="mt-0"
          result={submittedDisplay}
          columns={["revision_number", "submitted_by_label", "submitted_at"]}
          empty="No submitted revision yet. Submit from Workspace when the draft is ready."
        />
        <DataPanel
          title="Review decisions"
          className="mt-0"
          result={reviewsDisplay}
          columns={["decision", "reviewer_label", "reason", "reviewed_at"]}
          empty="No approve, reject, or clarification decisions recorded."
        />
        <DataPanel
          title="Audit trail (session)"
          description="Onboarding-related audit events. Visible when you hold workflow.submit, workflow.approve at this scope, or tenant audit.read."
          className="mt-0"
          result={audit}
          columns={["action", "object_type", "occurred_at"]}
        />
      </ContentSection>

      <ContentSection title="Arrangement, identity & selected activities">
        <Callout tone="info" title={`Onboarding summary · ${arrangementLabel}`}>
          <ul className="grid gap-1 text-sm">
            <li>
              <strong>Legal entity:</strong>{" "}
              {String(draftBusiness.legalName ?? "").trim() ||
                (draftBusiness.existingLegalEntityId ? "Existing legal entity linked" : "Not set")}
            </li>
            <li>
              <strong>Operating business:</strong>{" "}
              {String(draftBusiness.operatingName ?? "").trim() ||
                String(draftBusiness.legalName ?? "").trim() ||
                "Not set"}
            </li>
            <li>
              <strong>Selected activities:</strong>{" "}
              {selectedActivities.length > 0 ? (
                selectedActivities.join(", ")
              ) : (
                <span className="text-[var(--bomi-danger)]">
                  None selected yet —{" "}
                  <Link href={`/onboarding/${id}/activities`} className="font-medium underline">
                    choose activities
                  </Link>{" "}
                  before activation.
                </span>
              )}
            </li>
          </ul>
        </Callout>
      </ContentSection>

      <OnboardingIndustryActivitiesForm
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        baseDraft={draft}
        editable={["draft", "in_progress", "saved", "clarification_required", "approved"].includes(
          status,
        )}
        initialModules={selectedActivities}
      />

      <RecordPanel
        title="Decisions & activation"
        description="Review actions are separate from canonical activation."
        className="mt-10"
      >
        {status === "approved" && canActivate && !readiness.canActivate ? (
          <Callout tone="warn" title="Draft incomplete for activation">
            {activateBlockedReason}{" "}
            <Link href={`/onboarding/${id}/activities`} className="font-medium text-[var(--bomi-copper)]">
              Activities
            </Link>
            ,{" "}
            <Link href={`/onboarding/${id}/people`} className="font-medium text-[var(--bomi-copper)]">
              Client admin
            </Link>
            ,{" "}
            <Link href={`/onboarding/${id}/business`} className="font-medium text-[var(--bomi-copper)]">
              Business
            </Link>
            , and{" "}
            <Link href={`/onboarding/${id}/locations`} className="font-medium text-[var(--bomi-copper)]">
              Locations
            </Link>{" "}
            tabs.
          </Callout>
        ) : null}
        {status === "approved" && canActivate && readiness.canActivate ? (
          <ApiForm
            title="Activate business (canonical records)"
            description="Creates or links the legal entity, creates the operating business and location chain, and registers only the activities selected on the Activities step. Grants and canonical org ownership go to the client administrator from the People step (not the activator)."
            endpoint={`/api/bomi/onboarding/${id}/activate`}
            scope={false}
            fields={[]}
            hidden={{ expectedRevision: String(row.revision ?? 1) }}
            submitLabel="Activate"
            testId="onboarding-activate"
            submitGateEnabled={readiness.canActivate}
            submitGateReason={activateBlockedReason}
          />
        ) : status === "approved" ? (
          <Callout tone="warn" title="Cannot activate">
            Session is approved, but activation requires either{" "}
            <code className="text-xs">access.manage_grants</code> at tenant scope or being the
            owner-confirmed Model A initiator with{" "}
            <code className="text-xs">shared.initiate_business_activation</code>.
          </Callout>
        ) : null}
        {!canReview ? (
          <Callout tone="info" title="Read-only reviewer">
            You do not hold <code className="text-xs">workflow.approve</code> at this onboarding scope.{" "}
            <code className="text-xs">access.manage_grants</code> is not required for review.
          </Callout>
        ) : reviewDecisionsOpen ? (
          <>
            <Callout tone="info" title="Who can record a decision">
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                <li>
                  <strong>Session owner (draft login):</strong> {label(owner)}
                  {isSessionOwner ? " (you)" : ""}
                </li>
                <li>
                  <strong>Your login:</strong> {label(own)}
                </li>
                {latestSubmitter ? (
                  <li>
                    <strong>Latest submitter:</strong> {label(latestSubmitter)}
                    {isLatestSubmitter ? " (you)" : ""}
                  </li>
                ) : null}
              </ul>
              <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
                BOMI does not allow the session owner or the person who submitted a revision to approve
                it. Another user with <code className="text-xs">workflow.approve</code> must decide.
              </p>
            </Callout>
            {blockedSelfReview ? (
              <Callout tone="warn" title="You cannot record approval on this session">
                {decisionBlockedReason}
              </Callout>
            ) : null}
            <ApiForm
              title="Approve submitted revision"
              description="Records approval for the chosen snapshot and moves the session toward activation."
              endpoint={`/api/bomi/onboarding/${id}/approve`}
              scope={false}
              fields={[
                {
                  name: "revisionId",
                  label: "Submitted revision",
                  required: true,
                  type: "select",
                  selectOptions: revisionSelectOptions,
                  defaultValue: defaultRevisionId,
                  help: "Lists revision number, business name from that snapshot, and who submitted it.",
                },
                { name: "reason", label: "Reason (optional for approve)", type: "textarea" },
              ]}
              submitLabel="Record approval"
              testId="onboarding-approve"
              submitGateEnabled={canRecordDecision}
              submitGateReason={decisionBlockedReason}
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
                  type: "select",
                  selectOptions: revisionSelectOptions,
                  defaultValue: defaultRevisionId,
                  help: "Same list as approve – pick the snapshot you are rejecting.",
                },
                { name: "reason", label: "Rejection reason", required: true, type: "textarea" },
              ]}
              submitLabel="Record rejection"
              testId="onboarding-reject"
              submitGateEnabled={canRecordDecision}
              submitGateReason={decisionBlockedReason}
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
                  type: "select",
                  selectOptions: revisionSelectOptions,
                  defaultValue: defaultRevisionId,
                },
                { name: "reason", label: "Clarification request", required: true, type: "textarea" },
              ]}
              submitLabel="Request clarification"
              testId="onboarding-clarify"
              submitGateEnabled={canRecordDecision}
              submitGateReason={decisionBlockedReason}
            />
          </>
        ) : (
          <Callout tone="info" title="Review decisions closed">
            <p className="text-sm">{decisionBlockedReason}</p>
          </Callout>
        )}
      </RecordPanel>
    </main>
  );
}