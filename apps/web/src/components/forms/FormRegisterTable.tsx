import Link from "next/link";
import { formatDateTime } from "../../lib/format";
import {
  formAccessChips,
  formAccessChipClass,
  formAccessKind,
  formOwnerLabel,
  type FormAccessChipTone,
  type FormAccessKind,
} from "../../lib/form-access";
import { FormAccessChips } from "./FormAccessChips";
import {
  formatFormAmount,
  formatFormPurchaseDate,
  formPurchaseDateRaw,
} from "../../lib/form-display";
import {
  DAILY_EXPENSE_TEMPLATE_CODE,
  statusLabel,
  type FormRow,
} from "../../lib/forms-schema";

function amount(row: FormRow): string {
  return formatFormAmount(
    row.total,
    typeof row.currency === "string" ? row.currency : undefined,
  );
}

function statusChipClass(status: string): string {
  if (status === "approved")
    return "border-[var(--bomi-good)]/30 bg-[color-mix(in_srgb,var(--bomi-good)_12%,white)] text-[var(--bomi-good)]";
  if (status === "rejected" || status === "void")
    return "border-[var(--bomi-danger)]/30 bg-[color-mix(in_srgb,var(--bomi-danger)_10%,white)] text-[var(--bomi-danger)]";
  if (status === "submitted" || status === "under_review")
    return "border-[var(--bomi-warn)]/35 bg-[color-mix(in_srgb,var(--bomi-warn)_12%,white)] text-[var(--bomi-warn)]";
  if (status === "clarification_required")
    return "border-[var(--bomi-copper)]/35 bg-[var(--bomi-accent-soft)] text-[var(--bomi-copper)]";
  return "border-[var(--bomi-info)]/25 bg-[color-mix(in_srgb,var(--bomi-info)_10%,white)] text-[var(--bomi-info)]";
}

function rowWash(kind: FormAccessKind): string {
  if (kind === "edit") return "bg-[color-mix(in_srgb,var(--bomi-good)_5%,white)]";
  if (kind === "review") return "bg-[color-mix(in_srgb,var(--bomi-warn)_6%,white)]";
  return "bg-[color-mix(in_srgb,var(--bomi-info)_4%,white)]";
}

function rowBar(kind: FormAccessKind, extraTones: readonly FormAccessChipTone[]): string {
  if (kind === "edit") return "shadow-[inset_3px_0_0_var(--bomi-good)]";
  if (kind === "review") return "shadow-[inset_3px_0_0_var(--bomi-warn)]";
  if (extraTones.includes("approved")) return "shadow-[inset_3px_0_0_var(--bomi-good)]";
  if (extraTones.includes("shared")) return "shadow-[inset_3px_0_0_var(--bomi-copper)]";
  return "shadow-[inset_3px_0_0_var(--bomi-info)]";
}

export function FormRegisterTable({
  rows,
  templateLabels,
  scopeLabels,
  currentUserId,
  holds,
}: {
  rows: FormRow[];
  templateLabels: Map<string, string>;
  scopeLabels: Map<string, string>;
  currentUserId: string;
  holds: (code: string, scopeType: string, scopeId: string | null) => boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bomi-good)]/30 bg-[color-mix(in_srgb,var(--bomi-good)_10%,white)] px-2.5 py-1 text-[var(--bomi-good)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--bomi-good)]" aria-hidden="true" />
          You can edit
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bomi-warn)]/30 bg-[color-mix(in_srgb,var(--bomi-warn)_10%,white)] px-2.5 py-1 text-[var(--bomi-warn)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--bomi-warn)]" aria-hidden="true" />
          Needs your review
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bomi-info)]/25 bg-[color-mix(in_srgb,var(--bomi-info)_8%,white)] px-2.5 py-1 text-[var(--bomi-info)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--bomi-info)]" aria-hidden="true" />
          View only
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${formAccessChipClass("approved")}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--bomi-good)]" aria-hidden="true" />
          You approved
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${formAccessChipClass("shared")}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--bomi-copper)]" aria-hidden="true" />
          Shared with you
        </span>
      </div>
      <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
        <caption className="sr-only">Forms visible to you</caption>
        <thead>
          <tr>
            {["Form", "Status", "Scope", "Total", "Owner", "Updated"].map((label) => (
              <th
                key={label}
                scope="col"
                className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isCreator = currentUserId === row.created_by;
            const canSubmit = holds("workflow.submit", row.scope_type, row.scope_id);
            const canApprove = holds("workflow.approve", row.scope_type, row.scope_id);
            const kind = formAccessKind({
              status: row.status,
              isCreator,
              canSubmit,
              canApprove,
            });
            const accessChips = formAccessChips({
              status: row.status,
              isCreator,
              canSubmit,
              canApprove,
              currentUserId,
              reviewedBy: row.reviewed_by,
              approvedBy: row.approved_by,
              sharedWithActor: row.shared_with_actor,
            });
            const owner = formOwnerLabel({
              createdBy: row.created_by,
              currentUserId,
              creatorName: row.creator_name,
              submitterName: row.submitter_name,
            });
            const serial =
              typeof row.data?.serial === "string" && row.data.serial.trim()
                ? row.data.serial
                : null;
            const purchaseDateRaw =
              row.template_code === DAILY_EXPENSE_TEMPLATE_CODE
                ? formPurchaseDateRaw(row.data)
                : null;
            const purchaseDateLabel = purchaseDateRaw
              ? formatFormPurchaseDate(purchaseDateRaw)
              : null;
            return (
              <tr
                key={row.id}
                className={`border-b border-[var(--bomi-border)] last:border-0 ${rowWash(kind)} ${rowBar(
                  kind,
                  accessChips.map((chip) => chip.tone),
                )}`}
              >
                <td className="px-3 py-3 align-top">
                  <Link href={`/forms/${row.id}`} className="font-medium underline">
                    {templateLabels.get(`${row.template_code}:${row.template_version}`) ??
                      row.template_code.replaceAll("_", " ")}
                  </Link>
                  <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                    {serial ? `${serial} · ` : ""}v{row.template_version} · rev {row.revision}
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="text-[var(--bomi-text-muted)]">
                      Created {formatDateTime(row.created_at)}
                    </span>
                    {purchaseDateLabel ? (
                      <span
                        className="inline-flex items-center rounded-lg border border-[color-mix(in_srgb,var(--bomi-copper)_28%,var(--bomi-border))] bg-[color-mix(in_srgb,var(--bomi-accent-soft)_55%,var(--bomi-surface))] px-2 py-0.5 font-medium text-[var(--bomi-ink)] shadow-[0_1px_0_color-mix(in_srgb,var(--bomi-border)_80%,transparent)]"
                        title="Purchase date on the expense (may differ from when the form was created)"
                      >
                        Purchased {purchaseDateLabel}
                      </span>
                    ) : null}
                  </span>
                </td>
                <td className="px-3 py-3 align-top">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${statusChipClass(row.status)}`}
                  >
                    {statusLabel(row.status)}
                  </span>
                </td>
                <td className="px-3 py-3 align-top">
                  {row.scope_id ? (scopeLabels.get(row.scope_id) ?? "–") : "Tenant"}
                </td>
                <td className="px-3 py-3 align-top tabular-nums">{amount(row)}</td>
                <td className="px-3 py-3 align-top">
                  <span className="block font-medium text-[var(--bomi-ink)]">{owner}</span>
                  {isCreator && row.creator_name ? (
                    <span className="mt-0.5 block truncate text-xs text-[var(--bomi-text-muted)]">
                      {row.creator_name}
                    </span>
                  ) : row.creator_position ? (
                    <span className="mt-0.5 block truncate text-xs text-[var(--bomi-text-muted)]">
                      {row.creator_position}
                    </span>
                  ) : null}
                  <FormAccessChips chips={accessChips} className="mt-1" />
                </td>
                <td className="px-3 py-3 align-top text-[var(--bomi-text-muted)]">
                  {formatDateTime(row.updated_at)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
