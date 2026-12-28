import { formatDateTime } from "../../lib/format";
import { formAccessChips, formAccessKind, formOwnerLabel } from "../../lib/form-access";
import { FormAccessChips } from "./FormAccessChips";
import type { FormRow } from "../../lib/forms-schema";

function initials(name: string): string {
  const parts = name
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function FormOwnerCard({
  form,
  currentUserId,
  canSubmit,
  canApprove,
}: {
  form: FormRow;
  currentUserId: string;
  canSubmit: boolean;
  canApprove: boolean;
}) {
  const isCreator = currentUserId === form.created_by;
  const owner = formOwnerLabel({
    createdBy: form.created_by,
    currentUserId,
    creatorName: form.creator_name,
    submitterName: form.submitter_name,
  });
  const displayName = owner === "You" ? form.creator_name?.trim() || "You" : owner;
  const kind = formAccessKind({
    status: form.status,
    isCreator,
    canSubmit,
    canApprove,
  });
  const roleBits = [form.creator_position, form.creator_department].filter(
    (value): value is string => Boolean(value && value.trim()),
  );

  let accessCopy = "You can open this form. Only the creator can edit a draft.";
  if (kind === "edit") {
    accessCopy = "You created this form. You can save changes and submit it for approval.";
  } else if (kind === "review") {
    accessCopy = "This form is waiting for your review. You cannot rewrite the creator’s draft.";
  } else if (isCreator && (form.status === "draft" || form.status === "clarification_required")) {
    accessCopy = "You created this form, but editing needs workflow.submit at this scope.";
  } else if (isCreator) {
    accessCopy = "You created this form. Submitted and approved forms stay locked.";
  }

  const tone =
    kind === "edit"
      ? "border-[var(--bomi-good)]/30 bg-[color-mix(in_srgb,var(--bomi-good)_8%,white)]"
      : kind === "review"
        ? "border-[var(--bomi-warn)]/30 bg-[color-mix(in_srgb,var(--bomi-warn)_8%,white)]"
        : "border-[var(--bomi-info)]/25 bg-[color-mix(in_srgb,var(--bomi-info)_7%,white)]";
  const accessChips = formAccessChips({
    status: form.status,
    isCreator,
    canSubmit,
    canApprove,
    currentUserId,
    reviewedBy: form.reviewed_by,
    approvedBy: form.approved_by,
    sharedWithActor: form.shared_with_actor,
  });

  return (
    <section className={`mt-6 rounded-[var(--bomi-radius-lg)] border p-4 sm:p-5 ${tone}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--bomi-ink)] text-sm font-semibold text-white"
          aria-hidden="true"
        >
          {initials(displayName === "You" ? form.creator_name || "You" : displayName)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Created by
          </p>
          <p className="mt-0.5 text-lg font-semibold text-[var(--bomi-ink)]">
            {displayName}
            {isCreator ? (
              <span className="ml-2 align-middle text-sm font-medium text-[var(--bomi-good)]">
                You
              </span>
            ) : null}
          </p>
          <dl className="mt-2 grid gap-1 text-sm text-[var(--bomi-text)] sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                Email
              </dt>
              <dd className="break-all">{form.creator_email?.trim() || "Email not on file"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                Position
              </dt>
              <dd>{roleBits.length > 0 ? roleBits.join(" · ") : "Position not recorded"}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
            Created {formatDateTime(form.created_at)}
            {form.submitter_name && form.submitter_name !== form.creator_name
              ? ` · Submitted by ${form.submitter_name}`
              : ""}
          </p>
        </div>
        <FormAccessChips chips={accessChips} />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--bomi-text)]">{accessCopy}</p>
      {form.shared_with_actor ? (
        <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
          The creator shared this form with you read-only. It appears in your register even when you
          do not hold workflow access at this scope.
        </p>
      ) : null}
      {form.status === "approved" &&
      currentUserId &&
      (form.reviewed_by === currentUserId || form.approved_by === currentUserId) ? (
        <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
          You recorded the approval decision on this form.
        </p>
      ) : null}
    </section>
  );
}
