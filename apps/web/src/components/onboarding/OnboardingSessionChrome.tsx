"use client";

import { useParams, usePathname } from "next/navigation";
import { OnboardingSessionSubNav } from "./OnboardingSessionSubNav";
import { OnboardingSessionStepStrip } from "./OnboardingSessionStepStrip";

function currentSegment(pathname: string, sessionId: string): string {
  const prefix = `/onboarding/${sessionId}`;
  if (pathname === prefix || pathname === `${prefix}/`) return "";
  if (pathname.startsWith(`${prefix}/`)) {
    return pathname.slice(prefix.length + 1).split("/")[0] ?? "";
  }
  return "";
}

export function OnboardingSessionChrome({ sessionId }: { sessionId: string }) {
  const pathname = usePathname();
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : sessionId;
  const segment = currentSegment(pathname, id);

  return (
    <>
      <OnboardingSessionStepStrip sessionId={id} currentSegment={segment} />
      <OnboardingSessionSubNav sessionId={id} />
    </>
  );
}