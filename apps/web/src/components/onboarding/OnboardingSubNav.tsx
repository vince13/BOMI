"use client";

import { WorkspaceSubNav } from "../WorkspaceSubNav";

const LINKS = [
  { href: "/onboarding", label: "Sessions", exact: true },
  { href: "/onboarding/new", label: "New draft" },
] as const;

export function OnboardingSubNav() {
  return (
    <WorkspaceSubNav links={LINKS} ariaLabel="Onboarding" testId="onboarding-subnav" />
  );
}