"use client";

import { usePathname } from "next/navigation";
import { WorkspaceSubNav } from "../WorkspaceSubNav";

export function OnboardingSessionSubNav() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const id = parts[1] === "onboarding" ? parts[2] : undefined;
  if (!id) return null;

  const base = `/onboarding/${id}`;
  const links = [
    { href: base, label: "Workspace", exact: true },
    { href: `${base}/business`, label: "Business" },
    { href: `${base}/locations`, label: "Locations" },
    { href: `${base}/review`, label: "Review" },
  ];

  return (
    <WorkspaceSubNav
      links={links}
      ariaLabel="Onboarding session"
      testId="onboarding-session-subnav"
    />
  );
}