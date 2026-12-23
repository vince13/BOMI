export type OnboardingSessionDisplayRow = {
  id: string;
  href: string;
  businessLabel: string;
  businessSubtitle: string;
  status: string;
  ownerLabel: string;
  updatedLabel: string;
  details: {
    scopeLabel: string;
    revision: string;
    legalName: string;
    operatingName: string;
    profileSnippet: string;
    ownerContactSummary: string;
  };
};