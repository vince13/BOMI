"use client";

import { useParams } from "next/navigation";
import { WorkspaceSubNav } from "../WorkspaceSubNav";

export function OnboardingSessionSubNav({ sessionId }: { sessionId?: string }) {
  const params = useParams();
  const id =
    sessionId ??
    (typeof params?.id === "string" ? params.id : undefined);
  if (!id) return null;

  const base = `/onboarding/${id}`;
  const links = [
    { href: `${base}/business`, label: "Business" },
    { href: `${base}/activities`, label: "Activities" },
    { href: `${base}/locations`, label: "Locations" },
    { href: `${base}/people`, label: "Client admin" },
    { href: base, label: "Workspace", exact: true },
    { href: `${base}/review`, label: "Review" },
  ];

  return (
    <WorkspaceSubNav
      links={links}
      ariaLabel="Onboarding session"
      testId="onboarding-session-subnav"
      sticky
    />
  );
}