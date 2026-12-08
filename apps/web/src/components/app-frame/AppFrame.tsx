import { AppFrameClient } from "./AppFrameClient";
import { NAV_GROUPS } from "./nav-config";

export interface AppFrameSession {
  tenantId: string;
  userAccountId: string;
}

export function AppFrame({
  children,
  session,
  tenantLabel,
}: {
  children: React.ReactNode;
  session: AppFrameSession | null;
  tenantLabel?: string;
}) {
  const tenant = tenantLabel ?? session?.tenantId ?? "No tenant";
  return (
    <AppFrameClient
      navGroups={NAV_GROUPS}
      session={session}
      tenantLabel={tenant}
    >
      {children}
    </AppFrameClient>
  );
}