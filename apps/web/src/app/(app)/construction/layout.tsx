import { ConsSubNav } from "../../../components/cons/ConsSubNav";

export default function ConstructionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-10" data-testid="cons-workspace-layout">
      <ConsSubNav />
      {children}
    </div>
  );
}