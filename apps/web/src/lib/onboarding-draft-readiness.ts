export type OnboardingDraftReadiness = {
  canSubmitForReview: boolean;
  missingForSubmit: string[];
  canActivate: boolean;
  missingForActivate: string[];
};

export function assessOnboardingDraft(draft: Record<string, unknown>): OnboardingDraftReadiness {
  const business = draft.business as Record<string, unknown> | undefined;
  const location = draft.proposedLocation as Record<string, unknown> | undefined;
  const activation = draft.activation as Record<string, unknown> | undefined;

  const legalName = String(business?.legalName ?? "").trim();
  const locationName = String(location?.name ?? "").trim();
  const bootstrap = String(activation?.bootstrapAdminUserAccountId ?? "").trim();

  const missingForSubmit: string[] = [];
  if (!legalName) missingForSubmit.push("Business → legal name");
  if (!locationName) missingForSubmit.push("Locations → proposed location name");

  const missingForActivate = [...missingForSubmit];
  if (!bootstrap) missingForActivate.push("Client admin → designated client administrator");

  return {
    canSubmitForReview: missingForSubmit.length === 0,
    missingForSubmit,
    canActivate: missingForActivate.length === 0,
    missingForActivate,
  };
}

export function readinessBlockedReason(
  missing: string[],
  action: "submit" | "activate",
): string {
  if (missing.length === 0) return "";
  const verb = action === "submit" ? "Submit for review" : "Activate";
  return `${verb} needs: ${missing.join("; ")}.`;
}