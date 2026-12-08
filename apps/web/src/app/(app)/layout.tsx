import { AppFrame } from "../../components/app-frame/AppFrame";
import { loadAppFrameContext } from "../../lib/app-session.server";

export default async function OperationalLayout({ children }: { children: React.ReactNode }) {
  const { session, tenantLabel } = await loadAppFrameContext();
  return (
    <AppFrame session={session} tenantLabel={tenantLabel}>
      {children}
    </AppFrame>
  );
}