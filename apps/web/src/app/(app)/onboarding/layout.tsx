import { OnboardingSubNav } from "../../../components/onboarding/OnboardingSubNav";

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-10" data-testid="onboarding-workspace-layout">
      <OnboardingSubNav />
      {children}
    </div>
  );
}