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
  | "account_not_provisioned"
  | "no_active_membership"
  | "tenant_not_authorised"
  | "tenant_selection_required"
  | "tenant_suspended"
  | "operating_business_not_authorised"
  | "identity_not_configured"
  | "membership_lookup_not_configured"
  | "request_role_not_permitted";

export type OperatingArrangement = "model_a" | "model_b";

export interface OperatingContextSummary {
  tenantId: string;
  tenantLegalName: string;
  businessId: string;
  businessName: string;
  arrangement: OperatingArrangement;
  isBusinessOwner: boolean;
}

export interface TenantAccessFailure {
  ok: false;
  reason: TenantAccessFailureReason;
}

export const industryModules = ["food_and_beverage", "hospitality", "construction"] as const;

export type IndustryModule = (typeof industryModules)[number];

export type ModuleAccessAction = "read" | "write";

export type OrganisationNodeType = "legal_entity" | "business" | "brand" | "branch" | "location";

export interface CrossModuleAccessRequest {
  sourceModule: IndustryModule;
  targetModule: IndustryModule;
  action: ModuleAccessAction;
  scopeType: OrganisationNodeType;
  scopeId: string;
}

export interface CrossModuleAccessSuccess {
  ok: true;
}

export interface CrossModuleAccessFailure {
  ok: false;
  reason: "module_access_not_granted";
}

export const evidenceAccessPermissions = [
  "evidence.capture",
  "evidence.read",
  "evidence.annotate",
  "audit.read",
] as const;

export type EvidenceAccessPermission = (typeof evidenceAccessPermissions)[number];

export type EvidenceScopeType = OrganisationNodeType | "tenant";

export interface EvidenceCaptureRequest {
  scopeType: OrganisationNodeType;
  scopeId: string;
  objectKey: string;
  contentType: string;
  byteSize: number;
  checksumSha256: string;
}

export interface EvidenceAnnotationRequest {
  evidenceObjectId: string;
  note: string;
}

export interface EvidenceAccessFailure {
  ok: false;
  reason: "evidence_access_not_granted";
}

export * from "./storefront-commerce";
export * from "./app-hub";
export * from "./moments";
