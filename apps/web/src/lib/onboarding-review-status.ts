/** Must match server `REVIEWABLE` in onboarding.ts — session statuses that accept new review decisions. */
export const ONBOARDING_REVIEW_DECISION_STATUSES = new Set([
  "submitted",
  "under_validation",
  "verified",
  "reviewed",
]);

export function onboardingReviewDecisionsOpen(status: string): boolean {
  return ONBOARDING_REVIEW_DECISION_STATUSES.has(status);
}