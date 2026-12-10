import { ManagementSubNav } from "../../../components/management/ManagementSubNav";

export default function ManagementLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-10 lg:pb-6" data-testid="management-workspace-layout">
      <ManagementSubNav />
      {children}
    </div>
  );
}