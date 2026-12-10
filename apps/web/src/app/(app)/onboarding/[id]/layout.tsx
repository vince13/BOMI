import { OnboardingSessionSubNav } from "../../../../components/onboarding/OnboardingSessionSubNav";

export default function OnboardingSessionLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OnboardingSessionSubNav />
      {children}
    </>
  );
}