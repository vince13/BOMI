import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import { vendorProcurementPromotionScopes } from "../../../../lib/forms-vendor-promotion";
import { Callout } from "../../../../components/Callout";
import { ContentSection } from "../../../../components/ContentSection";
import { FormDocument } from "../../../../components/forms/FormDocument";
import { FormMemberShare } from "../../../../components/forms/FormMemberShare";
import { FormOwnerCard } from "../../../../components/forms/FormOwnerCard";
import { FormEvidenceSection } from "../../../../components/forms/FormEvidenceSection";
import { FormCanonicalPostingPanel } from "../../../../components/forms/FormCanonicalPostingPanel";
import { FormWorkbench } from "../../../../components/forms/FormWorkbench";
import { PageHeader } from "../../../../components/PageHeader";
import { SurfaceCard } from "../../../../components/SurfaceCard";
import { formatDateTime } from "../../../../lib/format";
import {
  formDecisionLabel,
  parseFormSchema,
  statusLabel,
  statusTone,
  type ExpenseVendor,
  type FormRow,
  type FormTemplateRow,
} from "../../../../lib/forms-schema";

export const dynamic = "force-dynamic";

type EligibleFormReviewer = {
  userAccountId: string;
  displayLabel: string;
  email: string | null;
  grantScope: "exact" | "tenant";
  canRecordDecision: boolean;
  exclusionReason: string | null;
};

const toneClasses: Record<string, string> = {
  success: "border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_12%,transparent)]",
  warn: "border-[var(--bomi-warn)]/40 bg-[color-mix(in_srgb,var(--bomi-warn)_12%,transparent)]",
  info: "border-[var(--bomi-info)]/40 bg-[color-mix(in_srgb,var(--bomi-info)_12%,transparent)]",
};

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm">{value}</dd>
    </div>
  );
}

export default async function FormDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [
    formResult,
    templates,
    permissions,
    members,
    teammates,
    session,
    vendors,
    nodes,
    attachments,
    eligibleReviewers,
  ] = await Promise.all([
    apiGet<FormRow>(`/api/v1/forms/${encodeURIComponent(id)}`),
    apiGet<FormTemplateRow[]>("/api/v1/forms/templates"),
    listPermissions(),
    apiGet<Array<{ user_account_id: string; label: string }>>(
      `/api/v1/forms/${encodeURIComponent(id)}/members`,
    ),
    apiGet<Array<{ id: string; label: string }>>("/api/v1/forms/teammates"),
    apiGet<{ userAccountId: string }>("/api/v1/auth/session"),
    apiGet<ExpenseVendor[]>("/api/v1/forms/vendors"),
    listNodes(),
    apiGet<
      Array<{
        id: string;
        evidence_object_id: string;
        kind: string;
        created_at: string;
        object_key: string | null;
        content_type: string | null;
      }>
    >(`/api/v1/forms/${encodeURIComponent(id)}/attachments`),
    apiGet<EligibleFormReviewer[]>(
      `/api/v1/forms/${encodeURIComponent(id)}/eligible-reviewers`,
    ),
  ]);

  if (!formResult.ok) {
    return (
      <main>
        <PageHeader
          title="Form unavailable"
          description="This form is not visible to you, or it no longer exists."
        />
        <Callout tone="warn" title={`Unavailable: ${formResult.message}`}>
          Code {formResult.code}. Nothing is guessed or shown outside your scope.
        </Callout>
        <p className="mt-6">
          <Link href="/forms" className="underline">
            Back to forms
          </Link>
        </p>
      </main>
    );
  }

  const form = formResult.data;
  const template = templates.ok
    ? templates.data.find(
        (row) => row.code === form.template_code && row.version === form.template_version,
      )
    : undefined;
  const schema = parseFormSchema(template?.schema);
  const title = template?.title ?? form.template_code.replaceAll("_", " ");
  const p = permissions.ok ? permissions.data : [];
  const promotionScopes = vendorProcurementPromotionScopes(p, nodes);
  const holds = (code: string) =>
    p.some(
      (permission) =>
        permission.code === code &&
        permission.scope_type === form.scope_type &&
        (permission.scope_id ?? null) === (form.scope_id ?? null),
    );
  const canSubmit = holds("workflow.submit");
  const canApprove = holds("workflow.approve");
  const currentUserId = session.ok ? session.data.userAccountId : "";
  const isCreator = Boolean(currentUserId) && currentUserId === form.created_by;
  const canEdit = canSubmit && isCreator;
  const editable = canEdit && (form.status === "draft" || form.status === "clarification_required");
  const canReview = canApprove && !isCreator && ["submitted", "under_review"].includes(form.status);
  const showWorkbench = editable || canReview || (canApprove && form.status !== "void");
  const scopeName = form.scope_id
    ? (nodes.find((node) => node.id === form.scope_id)?.name ??
      form.scope_type.replaceAll("_", " "))
    : "Tenant";
  const canCaptureEvidence = p.some(
    (permission) =>
      permission.code === "evidence.capture" &&
      permission.scope_type === form.scope_type &&
      (permission.scope_id ?? null) === (form.scope_id ?? null),
  );
  const captureNodes =
    form.scope_type === "tenant"
      ? nodes.filter((node) => node.scopeType === "business")
      : nodes.filter((node) => node.id === form.scope_id && node.scopeType === form.scope_type);
  const pendingReview = form.status === "submitted" || form.status === "under_review";
  const actionableApprovers =
    eligibleReviewers.ok && pendingReview
      ? eligibleReviewers.data.filter((person) => person.canRecordDecision)
      : [];

  return (
    <main>
      <PageHeader
        title={title}
        description="Drafts are editable and never count. Submitted forms are locked. Approved forms are the retained source document."
        actions={
          <Link href={`/forms/${form.id}/print`} className="bomi-btn-secondary bomi-focus-ring">
            Print / save PDF
          </Link>
        }
      />
      {pendingReview ? (
        <Callout tone="success" title="Submitted for approval">
          <p>
            This form is locked for editing while a reviewer with approval permission decides. You
            can still print it or share read-only access with team members.
          </p>
          {!eligibleReviewers.ok ? (
            <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">
              Approver directory could not be loaded ({eligibleReviewers.message}). Someone with{" "}
              <code className="text-xs">workflow.approve</code> at this scope still needs to review
              it.
            </p>
          ) : actionableApprovers.length > 0 ? (
            <div className="mt-3">
              <p className="text-sm font-semibold">Review and approve with:</p>
              <ul className="mt-2 space-y-1 text-sm">
                {actionableApprovers.map((person) => (
                  <li key={person.userAccountId}>
                    <span className="font-medium">{person.displayLabel}</span>
                    {person.email ? (
                      <>
                        {" "}
                        ·{" "}
                        <a
                          href={`mailto:${person.email}`}
                          className="underline decoration-[var(--bomi-copper)]"
                        >
                          {person.email}
                        </a>
                      </>
                    ) : null}
                    {person.grantScope === "tenant" ? (
                      <span className="text-[var(--bomi-text-muted)]"> · tenant-wide approver</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--bomi-warn)]">
              No one can record approval yet: either no user holds{" "}
              <code className="text-xs">workflow.approve</code> at this scope, or only the creator
              or submitter is listed. Grant an independent approver under Management → Access.
            </p>
          )}
        </Callout>
      ) : null}
      {form.status === "approved" ? (
        <Callout tone="success" title="Approved">
          This form is the retained source document. It cannot be edited.
        </Callout>
      ) : null}
      {form.status === "approved_pending_posting" ? (
        <Callout tone="info" title="Approved — posting pending">
          Review is complete. Operational posting to procurement or finance has not finished yet.
        </Callout>
      ) : null}
      {form.status === "posting_in_progress" ? (
        <Callout tone="info" title="Posting in progress">
          Canonical posting is running. Refresh if this state persists longer than expected.
        </Callout>
      ) : null}
      {form.status === "posted" ? (
        <Callout tone="success" title="Posted">
          This approved form has been posted to operations. Linked records appear below.
        </Callout>
      ) : null}
      {form.status === "posting_failed" ? (
        <Callout tone="warn" title="Posting failed">
          Review was recorded, but operational posting did not complete. Someone with the required
          procurement or finance permission can retry posting below.
        </Callout>
      ) : null}
      {form.status === "void" ? (
        <Callout tone="warn" title="Void">
          This form is void and kept for audit only. It no longer counts toward operations.
        </Callout>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`rounded-full border px-3 py-1 text-sm font-medium ${toneClasses[statusTone(form.status)]}`}
        >
          {statusLabel(form.status)}
        </span>
        <span className="text-sm text-[var(--bomi-text-muted)]">
          Revision {form.revision} · v{form.template_version} ·{" "}
          {form.channel === "public_link" ? "Public link" : "Internal"}
        </span>
        <Link href="/forms" className="text-sm underline">
          All forms
        </Link>
      </div>

      <FormOwnerCard
        form={form}
        currentUserId={currentUserId}
        canSubmit={canSubmit}
        canApprove={canApprove}
      />

      <SurfaceCard as="section" className="mt-6" padding="lg">
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <Meta label="Scope" value={scopeName} />
          <Meta
            label="Submitted"
            value={
              form.submitted_at
                ? `${form.submitter_name ?? form.creator_name ?? "Internal"} · ${formatDateTime(form.submitted_at)}`
                : "Not submitted"
            }
          />
          <Meta
            label="Decision"
            value={
              form.reviewed_at
                ? `${formDecisionLabel(form)} · ${formatDateTime(form.reviewed_at)}`
                : formDecisionLabel(form)
            }
          />
          <Meta
            label="Total"
            value={
              form.total
                ? `${Number(form.total).toLocaleString()}${form.currency ? ` ${form.currency}` : ""}`
                : "–"
            }
          />
          <Meta label="Created" value={formatDateTime(form.created_at)} />
          <Meta label="Last change" value={formatDateTime(form.updated_at)} />
        </dl>
        {form.review_reason ? (
          <p className="mt-4 rounded border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm">
            <span className="font-semibold">Review note:</span> {form.review_reason}
          </p>
        ) : null}
        {form.void_reason ? (
          <p className="mt-4 rounded border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm">
            <span className="font-semibold">Void reason:</span> {form.void_reason}
          </p>
        ) : null}
      </SurfaceCard>

      <div className="mt-6">
        <FormCanonicalPostingPanel
          formId={form.id}
          status={form.status}
          postingError={
            typeof form.posting_error === "string" ? form.posting_error : null
          }
          revision={form.revision}
          templateCode={form.template_code}
        />
      </div>

      {!template ? (
        <div className="mt-6">
          <Callout tone="warn" title="Template version not available">
            The template for this form version is not visible to you. The record is kept; fields
            cannot be rendered.
          </Callout>
        </div>
      ) : (
        <ContentSection title="Form content">
          {!editable ? (
            <SurfaceCard as="section" padding="lg">
              <FormDocument
                schema={schema}
                data={form.data}
                templateCode={form.template_code}
              />
            </SurfaceCard>
          ) : null}
          {showWorkbench ? (
            <FormWorkbench
              key={form.id}
              form={form}
              schema={schema}
              canSubmit={canEdit}
              canApprove={canApprove}
              isCreator={isCreator}
              vendors={vendors.ok ? vendors.data : []}
              promotionScopes={promotionScopes}
            />
          ) : null}
          {isCreator && members.ok && form.status !== "void" ? (
            <FormMemberShare
              formId={form.id}
              initialMembers={members.data}
              teammates={teammates.ok ? teammates.data : []}
            />
          ) : null}
        </ContentSection>
      )}
      <FormEvidenceSection
        formId={form.id}
        formStatus={form.status}
        captureNodes={captureNodes}
        attachments={attachments.ok ? attachments.data : []}
        canAttach={canCaptureEvidence}
      />
    </main>
  );
}
