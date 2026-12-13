import { redirect } from "next/navigation";
import { AppFrame } from "../../components/app-frame/AppFrame";
import { loadAppFrameContext } from "../../lib/app-session.server";

export default async function OperationalLayout({ children }: { children: React.ReactNode }) {
  const { session, tenantLabel, permissions, permissionsAvailable } = await loadAppFrameContext();
  if (!session) {
    redirect("/login?reason=session");
  }
  return (
    <AppFrame
      session={session}
      tenantLabel={tenantLabel}
      permissions={permissions}
      permissionsAvailable={permissionsAvailable}
    >
      {children}
    </AppFrame>
  );
}
