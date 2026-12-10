import { HospSubNav } from "../../../components/hosp/HospSubNav";

export default function HospitalityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-10" data-testid="hosp-workspace-layout">
      <HospSubNav />
      {children}
    </div>
  );
}