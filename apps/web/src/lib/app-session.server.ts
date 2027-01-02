import { activeSessionWithRefresh } from "./session-active.server";
import { requestBackend } from "./api.server";
import type { EffectivePermission } from "./organisation.server";
import { BUSINESS_TIME_DISPLAY, type BusinessTimeDisplay } from "./format";

export interface AppFrameSessionSummary {
  tenantId: string;
  userAccountId: string;
  email: string | null;
  displayName: string | null;
}

export type OperatingContextSummary = {
  tenantId: string;
  tenantLegalName: string;
  businessId: string;
  businessName: string;
  arrangement: "model_a" | "model_b";
};

export async function loadAppFrameContext(): Promise<{
  session: AppFrameSessionSummary | null;
  tenantLabel: string;
  tenantStatus: "active" | "suspended";
  canRecoverSuspendedTenant: boolean;
  selectedBusinessUnavailable: boolean;
  operatingContexts: OperatingContextSummary[];
  operatingBusinessId: string | null;
  permissions: EffectivePermission[];
  permissionsAvailable: boolean;
  timeDisplay: BusinessTimeDisplay;
}> {
  const local = await activeSessionWithRefresh();
  if (!local) {
    return {
      session: null,
      tenantLabel: "Not signed in",
      tenantStatus: "active",
      canRecoverSuspendedTenant: false,
      selectedBusinessUnavailable: false,
      operatingContexts: [],
      operatingBusinessId: null,
      permissions: [],
      permissionsAvailable: false,
      timeDisplay: BUSINESS_TIME_DISPLAY,
    };
  }
  const verified = await requestBackend<{
    userAccountId: string;
    tenantId: string;
    tenantStatus?: "active" | "suspended";
    canRecoverSuspendedTenant?: boolean;
    tenantLegalName?: string;
    displayName?: string | null;
    displayTimeZone?: string;
    displayTimeZoneLabel?: string;
  }>(local.token, local.tenantId, "/api/v1/auth/session", { method: "GET" });
  if (!verified.ok) {
    return {
      session: null,
      tenantLabel: "Session expired",
      tenantStatus: "active",
      canRecoverSuspendedTenant: false,
      selectedBusinessUnavailable: false,
      operatingContexts: [],
      operatingBusinessId: null,
      permissions: [],
      permissionsAvailable: false,
      timeDisplay: BUSINESS_TIME_DISPLAY,
    };
  }
  const tenantStatus: "active" | "suspended" =
    verified.data.tenantStatus === "suspended" ? "suspended" : "active";
  const canRecoverSuspendedTenant = verified.data.canRecoverSuspendedTenant === true;
  const timeDisplay: BusinessTimeDisplay = {
    timeZone: verified.data.displayTimeZone ?? BUSINESS_TIME_DISPLAY.timeZone,
    label: verified.data.displayTimeZoneLabel ?? BUSINESS_TIME_DISPLAY.label,
  };
  const claims = readTokenClaims(local.token);
  const session: AppFrameSessionSummary = {
    tenantId: verified.data.tenantId,
    userAccountId: verified.data.userAccountId,
    email: typeof claims?.email === "string" ? claims.email : null,
    displayName:
      tenantStatus === "active"
        ? (verified.data.displayName ??
          (typeof claims?.name === "string" ? claims.name : null) ??
          null)
        : null,
  };

  let tenantLabel =
    verified.data.tenantLegalName?.trim() || `Tenant ${local.tenantId.slice(0, 8)}…`;

  if (tenantStatus === "suspended") {
    return {
      session,
      tenantLabel,
      tenantStatus,
      canRecoverSuspendedTenant,
      selectedBusinessUnavailable: false,
      operatingContexts: [],
      operatingBusinessId: null,
      permissions: [],
      permissionsAvailable: false,
      timeDisplay,
    };
  }

  if (!verified.data.tenantLegalName?.trim()) {
    const memberships = await requestBackend<Array<{ tenantId: string; legalName: string }>>(
      local.token,
      undefined,
      "/api/v1/tenants",
      { method: "GET" },
    );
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
  }

  const operatingContextsRes = await requestBackend<OperatingContextSummary[]>(
    local.token,
    undefined,
    "/api/v1/auth/operating-contexts",
    { method: "GET" },
  );
  const operatingContexts = operatingContextsRes.ok ? operatingContextsRes.data : [];
  const rawOperatingBusinessId = local.operatingBusinessId ?? null;
  const selectedBusinessUnavailable =
    Boolean(rawOperatingBusinessId) &&
    operatingContextsRes.ok &&
    !operatingContexts.some(
      (ctx) =>
        ctx.tenantId === local.tenantId && ctx.businessId === rawOperatingBusinessId,
    );
  const operatingBusinessId = selectedBusinessUnavailable ? null : rawOperatingBusinessId;
  const effective = await requestBackend<EffectivePermission[]>(
    local.token,
    local.tenantId,
    "/api/v1/operational/effective-permissions",
    { method: "GET", operatingBusinessId: operatingBusinessId ?? undefined },
  );
  return {
    operatingContexts,
    operatingBusinessId,
    session,
    tenantLabel,
    tenantStatus,
    canRecoverSuspendedTenant,
    selectedBusinessUnavailable,
    permissions: effective.ok ? effective.data : [],
    permissionsAvailable: effective.ok,
    timeDisplay,
  };
}

function readTokenClaims(token: string): Record<string, unknown> | null {
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    const claims = JSON.parse(decoded) as unknown;
    return typeof claims === "object" && claims !== null
      ? (claims as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
