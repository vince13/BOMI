import { assessOnboardingDraft } from "./onboarding-draft-readiness";

describe("assessOnboardingDraft", () => {
  it("blocks submit until legal and location names exist", () => {
    const result = assessOnboardingDraft({
      business: { legalName: "Acme Ltd" },
    });
    expect(result.canSubmitForReview).toBe(false);
    expect(result.missingForSubmit).toContain("Locations → proposed location name");
  });

  it("blocks activate until bootstrap admin is set", () => {
    const result = assessOnboardingDraft({
      business: { legalName: "Acme Ltd" },
      proposedLocation: { name: "Main site" },
    });
    expect(result.canSubmitForReview).toBe(true);
    expect(result.canActivate).toBe(false);
    expect(result.missingForActivate).toContain(
      "Client admin → designated client administrator",
    );
  });
});