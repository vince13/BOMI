export interface HealthResponse {
  status: "ok";
  service: "bomi-web" | "bomi-server";
  packageId: "BOMI-IMPL-001";
}

export interface TenantAccessRequest {
  requestedTenantId?: string | null;
}

export interface TenantAccessSuccess {
  ok: true;
  tenantId: string;
}

export type TenantAccessFailureReason =
  | "unauthenticated"
  | "no_active_membership"
  | "tenant_not_authorised"
  | "tenant_selection_required"
  | "identity_not_configured"
  | "membership_lookup_not_configured"
  | "request_role_not_permitted";

export interface TenantAccessFailure {
  ok: false;
  reason: TenantAccessFailureReason;
}
