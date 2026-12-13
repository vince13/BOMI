import { readLocalSession } from "./session.server";
import { requestBackend } from "./api.server";
import type { EffectivePermission } from "./organisation.server";

export async function loadAppFrameContext(): Promise<{
  session: { tenantId: string; userAccountId: string } | null;
  tenantLabel: string;
  permissions: EffectivePermission[];
  permissionsAvailable: boolean;
}> {
  const local = await readLocalSession();
  if (!local) {
    return {
      session: null,
      tenantLabel: "Not signed in",
      permissions: [],
      permissionsAvailable: false,
    };
  }
  const verified = await requestBackend<{ userAccountId: string; tenantId: string }>(
    local.token,
    local.tenantId,
    "/api/v1/auth/session",
    { method: "GET" },
  );
  if (!verified.ok) {
    return {
      session: null,
      tenantLabel: "Session expired",
      permissions: [],
      permissionsAvailable: false,
    };
  }
  const memberships = await requestBackend<Array<{ tenantId: string; legalName: string }>>(
    local.token,
    undefined,
    "/api/v1/tenants",
    { method: "GET" },
  );
  let tenantLabel = `Tenant ${local.tenantId.slice(0, 8)}…`;
  if (memberships.ok) {
    const match = memberships.data.find((t) => t.tenantId === local.tenantId);
    if (match?.legalName) tenantLabel = match.legalName;
  } else {
    const orgs = await requestBackend<Array<{ id: string; legal_name?: string; name?: string }>>(
      local.token,
      local.tenantId,
      "/api/v1/organisation/legal-entities",
      { method: "GET" },
    );
    if (orgs.ok && orgs.data[0]) {
      const row = orgs.data[0];
      tenantLabel = String(row.legal_name ?? row.name ?? tenantLabel);
    }
  }
  const effective = await requestBackend<EffectivePermission[]>(
    local.token,
    local.tenantId,
    "/api/v1/operational/effective-permissions",
    { method: "GET" },
  );
  return {
    session: {
      tenantId: verified.data.tenantId,
      userAccountId: verified.data.userAccountId,
    },
    tenantLabel,
    permissions: effective.ok ? effective.data : [],
    permissionsAvailable: effective.ok,
  };
}
