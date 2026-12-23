import { OnboardingSessionChrome } from "../../../../components/onboarding/OnboardingSessionChrome";
import { OnboardingSessionProgressLoader } from "../../../../components/onboarding/OnboardingSessionProgressLoader";

export default async function OnboardingSessionLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <OnboardingSessionChrome sessionId={id} />
      <OnboardingSessionProgressLoader sessionId={id} />
      {children}
    </>
  );
}