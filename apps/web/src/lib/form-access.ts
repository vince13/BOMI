export type FormAccessKind = "edit" | "review" | "view";
export type FormAccessChipTone = FormAccessKind | "approved" | "shared";

export interface FormAccessChip {
  tone: FormAccessChipTone;
  label: string;
}

export function formAccessChipClass(tone: FormAccessChipTone): string {
  if (tone === "edit")
    return "border-[var(--bomi-good)]/30 bg-[color-mix(in_srgb,var(--bomi-good)_12%,white)] text-[var(--bomi-good)]";
  if (tone === "review")
    return "border-[var(--bomi-warn)]/35 bg-[color-mix(in_srgb,var(--bomi-warn)_12%,white)] text-[var(--bomi-warn)]";
  if (tone === "approved")
    return "border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_18%,white)] text-[var(--bomi-good)]";
  if (tone === "shared")
    return "border-[var(--bomi-copper)]/35 bg-[var(--bomi-accent-soft)] text-[var(--bomi-copper)]";
  return "border-[var(--bomi-info)]/25 bg-[color-mix(in_srgb,var(--bomi-info)_8%,white)] text-[var(--bomi-info)]";
}

export function youApprovedForm(options: {
  status: string;
  currentUserId: string;
  reviewedBy: string | null;
  approvedBy: string | null;
}): boolean {
  if (options.status !== "approved" || !options.currentUserId) return false;
  return (
    options.reviewedBy === options.currentUserId ||
    options.approvedBy === options.currentUserId
  );
}

export function isFormSharedWithActor(sharedWithActor: boolean | undefined): boolean {
  return sharedWithActor === true;
}

export function formOwnerLabel(options: {
  createdBy: string;
  currentUserId: string;
  creatorName?: string | null;
  submitterName?: string | null;
}): string {
  if (options.currentUserId && options.createdBy === options.currentUserId) return "You";
  const name = options.creatorName?.trim() || options.submitterName?.trim();
  if (name) return name;
  return "Team member";
}

export function formAccessKind(options: {
  status: string;
  isCreator: boolean;
  canSubmit: boolean;
  canApprove: boolean;
}): FormAccessKind {
  const draftLike = options.status === "draft" || options.status === "clarification_required";
  if (draftLike && options.isCreator && options.canSubmit) return "edit";
  const reviewLike = options.status === "submitted" || options.status === "under_review";
  if (reviewLike && options.canApprove && !options.isCreator) return "review";
  return "view";
}

export function formAccessLabel(kind: FormAccessKind): string {
  if (kind === "edit") return "You can edit";
  if (kind === "review") return "Needs your review";
  return "View only";
}

export function formAccessChips(options: {
  status: string;
  isCreator: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  currentUserId: string;
  reviewedBy: string | null;
  approvedBy: string | null;
  sharedWithActor?: boolean;
}): FormAccessChip[] {
  const kind = formAccessKind({
    status: options.status,
    isCreator: options.isCreator,
    canSubmit: options.canSubmit,
    canApprove: options.canApprove,
  });
  const chips: FormAccessChip[] = [{ tone: kind, label: formAccessLabel(kind) }];
  if (
    youApprovedForm({
      status: options.status,
      currentUserId: options.currentUserId,
      reviewedBy: options.reviewedBy,
      approvedBy: options.approvedBy,
    })
  ) {
    chips.push({ tone: "approved", label: "You approved" });
  }
  if (isFormSharedWithActor(options.sharedWithActor)) {
    chips.push({ tone: "shared", label: "Shared with you" });
  }
  return chips;
}
