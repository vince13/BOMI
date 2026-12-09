import { ConsSubNav } from "../../../components/cons/ConsSubNav";

export default function ConstructionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6" data-testid="cons-workspace-layout">
      <ConsSubNav />
      {children}
    </div>
  );
}