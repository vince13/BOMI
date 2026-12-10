import { FbSubNav } from "../../../components/fb/FbSubNav";

export default function FoodBeverageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="pb-10" data-testid="fb-workspace-layout">
      <FbSubNav />
      {children}
    </div>
  );
}