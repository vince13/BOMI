import { OnboardingSessionProgress } from "./OnboardingSessionProgress";
import { apiGet } from "../../lib/api.server";
import { onboardingBusinessLabel } from "../../lib/onboarding-session-display";
import { listNodes } from "../../lib/organisation.server";
import type { JsonRecord } from "../../lib/records";

export async function OnboardingSessionProgressLoader({ sessionId }: { sessionId: string }) {
  const [session, nodes] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${sessionId}`),
    listNodes(),
  ]);
  if (!session.ok) return null;
  const label = onboardingBusinessLabel(session.data, nodes);
  return <OnboardingSessionProgress sessionId={sessionId} businessLabel={label} />;
}