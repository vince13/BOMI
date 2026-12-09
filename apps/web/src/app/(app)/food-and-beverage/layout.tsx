import { FbSubNav } from "../../../components/fb/FbSubNav";

export default function FoodBeverageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6" data-testid="fb-workspace-layout">
      <FbSubNav />
      {children}
    </div>
  );
}