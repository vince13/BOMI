import { HospSubNav } from "../../../components/hosp/HospSubNav";

export default function HospitalityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6" data-testid="hosp-workspace-layout">
      <HospSubNav />
      {children}
    </div>
  );
}