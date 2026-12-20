export type FormAccessKind = "edit" | "review" | "view";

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
