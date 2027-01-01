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
  const existingLegalEntityId = String(business?.existingLegalEntityId ?? "").trim();
  const locationName = String(location?.name ?? "").trim();
  const bootstrap = String(activation?.bootstrapAdminUserAccountId ?? "").trim();

  const missingForSubmit: string[] = [];
  if (!legalName && !existingLegalEntityId) missingForSubmit.push("Business → legal name");
  if (!locationName) missingForSubmit.push("Locations → proposed location name");

  const missingForActivate = [...missingForSubmit];
  if (!bootstrap) missingForActivate.push("Client admin → designated client administrator");
  const industryRaw = Array.isArray(activation?.industryModules) ? activation.industryModules : [];
  const industryModules = industryRaw
    .map((value) => String(value).trim())
    .filter(
      (code) =>
        code === "food_and_beverage" || code === "hospitality" || code === "construction",
    );
  if (industryModules.length === 0) {
    missingForActivate.push("Activities → at least one business activity (industry module)");
  }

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

export type OnboardingSubmitCheckItem = {
  label: string;
  detail: string;
  met: boolean;
  href: string;
};

/** What must be in saved draft_content before Submit revision enables (not activate). */
export function onboardingSubmitChecks(
  sessionId: string,
  draft: Record<string, unknown>,
): OnboardingSubmitCheckItem[] {
  const business = draft.business as Record<string, unknown> | undefined;
  const location = draft.proposedLocation as Record<string, unknown> | undefined;
  const legalName = String(business?.legalName ?? "").trim();
  const operatingName = String(business?.operatingName ?? "").trim();
  const locationName = String(location?.name ?? "").trim();

  return [
    {
      label: "Legal name saved on Business tab",
      detail: legalName
        ? `“${legalName}” is in the draft.`
        : operatingName
          ? `Operating name “${operatingName}” is saved, but submit requires the separate Legal name field — fill it on Business and click Save draft section.`
          : "Business → legal name — then Save draft section (operating / trading name alone is not enough).",
      met: Boolean(legalName),
      href: `/onboarding/${sessionId}/business`,
    },
    {
      label: "Proposed location name saved on Locations tab",
      detail: locationName
        ? `“${locationName}” is in the draft.`
        : "Locations → proposed location name — site label customers recognise, not the company legal name — then Save draft section.",
      met: Boolean(locationName),
      href: `/onboarding/${sessionId}/locations`,
    },
  ];
}