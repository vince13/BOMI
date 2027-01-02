import { redirect } from "next/navigation";
import { AppFrame } from "../../components/app-frame/AppFrame";
import { OrganisationSuspendedScreen } from "../../components/app-frame/OrganisationSuspendedScreen";
import { loadAppFrameContext } from "../../lib/app-session.server";
import { TimeZoneProvider } from "../../components/TimeZoneProvider";

export default async function OperationalLayout({ children }: { children: React.ReactNode }) {
  const {
    session,
    tenantLabel,
    tenantStatus,
    canRecoverSuspendedTenant,
    selectedBusinessUnavailable,
    operatingContexts,
    operatingBusinessId,
    permissions,
    permissionsAvailable,
    timeDisplay,
  } = await loadAppFrameContext();
  if (!session) {
    redirect("/login?reason=session");
  }
  if (tenantStatus === "suspended") {
    return (
      <TimeZoneProvider value={timeDisplay}>
        <OrganisationSuspendedScreen
          tenantLabel={tenantLabel}
          canRecover={canRecoverSuspendedTenant}
        />
      </TimeZoneProvider>
    );
  }
  return (
    <TimeZoneProvider value={timeDisplay}>
      <AppFrame
        session={session}
        tenantLabel={tenantLabel}
        operatingContexts={operatingContexts}
        operatingBusinessId={operatingBusinessId}
        selectedBusinessUnavailable={selectedBusinessUnavailable}
        permissions={permissions}
        permissionsAvailable={permissionsAvailable}
      >
        {children}
      </AppFrame>
    </TimeZoneProvider>
  );
}
