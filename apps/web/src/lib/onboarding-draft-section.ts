/** True when this section key exists on the session draft (saved at least once). */
export function onboardingDraftSectionPersisted(
  draft: Record<string, unknown>,
  sectionKey: string,
): boolean {
  return Object.prototype.hasOwnProperty.call(draft, sectionKey);
}