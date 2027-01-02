import { AppFrameClient } from "./AppFrameClient";
import { NAV_GROUPS } from "./nav-config";
import type { EffectivePermission } from "../../lib/organisation.server";
import type { OperatingContextSummary } from "../../lib/app-session.server";

export interface AppFrameSession {
  tenantId: string;
  userAccountId: string;
  email?: string | null;
  displayName?: string | null;
}

export function AppFrame({
  children,
  session,
  tenantLabel,
  operatingContexts = [],
  operatingBusinessId = null,
  selectedBusinessUnavailable = false,
  permissions = [],
  permissionsAvailable = false,
}: {
  children: React.ReactNode;
  session: AppFrameSession | null;
  tenantLabel?: string;
  operatingContexts?: readonly OperatingContextSummary[];
  operatingBusinessId?: string | null;
  selectedBusinessUnavailable?: boolean;
  permissions?: readonly EffectivePermission[];
  permissionsAvailable?: boolean;
}) {
  const tenant = tenantLabel ?? session?.tenantId ?? "No tenant";
  return (
    <AppFrameClient
      navGroups={NAV_GROUPS}
      session={session}
      tenantLabel={tenant}
      operatingContexts={operatingContexts}
      operatingBusinessId={operatingBusinessId}
      selectedBusinessUnavailable={selectedBusinessUnavailable}
      permissions={permissions}
      permissionsAvailable={permissionsAvailable}
    >
      {children}
    </AppFrameClient>
  );
}
