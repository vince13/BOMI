import { redirect } from "next/navigation";
import { AppFrame } from "../../components/app-frame/AppFrame";
import { loadAppFrameContext } from "../../lib/app-session.server";
import { TimeZoneProvider } from "../../components/TimeZoneProvider";

export default async function OperationalLayout({ children }: { children: React.ReactNode }) {
  const { session, tenantLabel, permissions, permissionsAvailable, timeDisplay } =
    await loadAppFrameContext();
  if (!session) {
    redirect("/login?reason=session");
  }
  return (
    <TimeZoneProvider value={timeDisplay}>
      <AppFrame
        session={session}
        tenantLabel={tenantLabel}
        permissions={permissions}
        permissionsAvailable={permissionsAvailable}
      >
        {children}
      </AppFrame>
    </TimeZoneProvider>
  );
}
