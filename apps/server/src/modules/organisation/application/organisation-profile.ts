import type {
  z,
} from "zod";
import type {
  businessProfileUpdateSchema,
  legalEntityProfileUpdateSchema,
  organisationNodeNameUpdateSchema,
  tenantProfileUpdateSchema,
} from "@bomi/validation";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { assertScopeWithinOperatingBusiness } from "./operating-context-enforcement";
import type { PermissionScopeType } from "./require-permission";

type TenantProfileInput = z.infer<typeof tenantProfileUpdateSchema>;
type LegalEntityProfileInput = z.infer<typeof legalEntityProfileUpdateSchema>;
type BusinessProfileInput = z.infer<typeof businessProfileUpdateSchema>;
type NodeNameInput = z.infer<typeof organisationNodeNameUpdateSchema>;

export interface TenantProfileRow extends Record<string, unknown> {
  id: string;
  legal_name: string;
  status: string;
  display_time_zone: string;
  display_time_zone_label: string;
  created_at: string;
  updated_at: string;
}

export interface LegalEntityProfileRow extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  name: string;
  registration_number: string | null;
  jurisdiction: string | null;
  status: string;
  owner_user_account_id: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessProfileRow extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  legal_entity_id: string;
  name: string;
  profile_summary: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  status: string;
  owner_user_account_id: string;
  created_at: string;
  updated_at: string;
}

export interface OrganisationSubNodeRow extends Record<string, unknown> {
  id: string;
  tenant_id: string;
  name: string;
  status: string;
  owner_user_account_id: string;
  updated_at: string;
}

function mapProfileDbError(error: unknown): never {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code)
      : undefined;
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (code === "23514" || code === "23503" || code === "22P02") {
    throw new ApiException(400, "validation_failed", "Profile update validation failed.");
  }
  throw error;
}

/**
 * D-3 compliant scoped profile authority check matching DB RLS helper
 * `bomi.current_actor_may_manage_organisation_profile(...)`.
 */
export async function requireOrganisationProfileAuthority(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<void> {
  if (scopeType !== "tenant" && scopeType !== "legal_entity" && scopeId) {
    await assertScopeWithinOperatingBusiness(client, scopeType, scopeId);
  }
  const result = await client.query<{ allowed: boolean }>(
    `SELECT bomi.current_actor_may_manage_organisation_profile($1, $2::uuid) AS allowed`,
    [scopeType, scopeId],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

export async function getTenantProfile(
  client: SessionQueryClient,
): Promise<TenantProfileRow> {
  const result = await client.query<TenantProfileRow>(
    `SELECT id, legal_name, status, display_time_zone, display_time_zone_label,
            created_at, updated_at
       FROM tenants
      WHERE id = bomi.current_tenant_id()`,
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "tenant_not_found", "Tenant profile was not found.");
  }
  return row;
}

export async function updateTenantProfile(
  client: SessionQueryClient,
  input: TenantProfileInput,
): Promise<TenantProfileRow> {
  await requireOrganisationProfileAuthority(client, "tenant", null);
  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.legalName !== undefined) {
    params.push(input.legalName);
    sets.push(`legal_name = $${params.length}`);
  }
  if (input.displayTimeZone !== undefined) {
    params.push(input.displayTimeZone);
    sets.push(`display_time_zone = $${params.length}`);
  }
  if (input.displayTimeZoneLabel !== undefined) {
    params.push(input.displayTimeZoneLabel);
    sets.push(`display_time_zone_label = $${params.length}`);
  }
  if (sets.length === 0) {
    throw new ApiException(
      400,
      "validation_failed",
      "At least one editable tenant profile field must be provided.",
    );
  }
  try {
    const result = await client.query<TenantProfileRow>(
      `UPDATE tenants
          SET ${sets.join(", ")}
        WHERE id = bomi.current_tenant_id()
        RETURNING id, legal_name, status, display_time_zone, display_time_zone_label,
                  created_at, updated_at`,
      params,
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(403, "permission_denied", "Permission is not granted.");
    }
    return row;
  } catch (error) {
    mapProfileDbError(error);
  }
}

export async function updateLegalEntityProfile(
  client: SessionQueryClient,
  legalEntityId: string,
  input: LegalEntityProfileInput,
): Promise<LegalEntityProfileRow> {
  const existing = await client.query<{ id: string }>(
    `SELECT id
       FROM legal_entities
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [legalEntityId],
  );
  if (!existing.rows[0]) {
    throw new ApiException(404, "legal_entity_not_found", "Legal entity was not found.");
  }
  await requireOrganisationProfileAuthority(client, "legal_entity", legalEntityId);

  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.registrationNumber !== undefined) {
    params.push(input.registrationNumber);
    sets.push(`registration_number = $${params.length}`);
  }
  if (input.jurisdiction !== undefined) {
    params.push(input.jurisdiction);
    sets.push(`jurisdiction = $${params.length}`);
  }
  if (sets.length === 0) {
    throw new ApiException(
      400,
      "validation_failed",
      "At least one editable legal entity profile field must be provided.",
    );
  }
  params.push(legalEntityId);
  try {
    const result = await client.query<LegalEntityProfileRow>(
      `UPDATE legal_entities
          SET ${sets.join(", ")}
        WHERE id = $${params.length}::uuid
          AND tenant_id = bomi.current_tenant_id()
        RETURNING id, tenant_id, name, registration_number, jurisdiction, status,
                  owner_user_account_id, created_at, updated_at`,
      params,
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(403, "permission_denied", "Permission is not granted.");
    }
    return row;
  } catch (error) {
    mapProfileDbError(error);
  }
}

export async function updateBusinessProfile(
  client: SessionQueryClient,
  businessId: string,
  input: BusinessProfileInput,
): Promise<BusinessProfileRow> {
  const existing = await client.query<{ id: string }>(
    `SELECT id
       FROM businesses
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [businessId],
  );
  if (!existing.rows[0]) {
    throw new ApiException(404, "business_not_found", "Business was not found.");
  }
  await requireOrganisationProfileAuthority(client, "business", businessId);

  const sets: string[] = [];
  const params: unknown[] = [];
  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.profileSummary !== undefined) {
    params.push(input.profileSummary);
    sets.push(`profile_summary = $${params.length}`);
  }
  if (input.contactEmail !== undefined) {
    params.push(input.contactEmail);
    sets.push(`contact_email = $${params.length}`);
  }
  if (input.contactPhone !== undefined) {
    params.push(input.contactPhone);
    sets.push(`contact_phone = $${params.length}`);
  }
  if (sets.length === 0) {
    throw new ApiException(
      400,
      "validation_failed",
      "At least one editable business profile field must be provided.",
    );
  }
  params.push(businessId);
  try {
    const result = await client.query<BusinessProfileRow>(
      `UPDATE businesses
          SET ${sets.join(", ")}
        WHERE id = $${params.length}::uuid
          AND tenant_id = bomi.current_tenant_id()
        RETURNING id, tenant_id, legal_entity_id, name, profile_summary,
                  contact_email, contact_phone, status, owner_user_account_id,
                  created_at, updated_at`,
      params,
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(403, "permission_denied", "Permission is not granted.");
    }
    return row;
  } catch (error) {
    mapProfileDbError(error);
  }
}

const SUB_NODE_TABLE = {
  brand: "brands",
  branch: "branches",
  location: "locations",
} as const;

export async function updateOrganisationSubNodeName(
  client: SessionQueryClient,
  nodeType: "brand" | "branch" | "location",
  nodeId: string,
  input: NodeNameInput,
): Promise<OrganisationSubNodeRow> {
  const table = SUB_NODE_TABLE[nodeType];
  const existing = await client.query<{ id: string }>(
    `SELECT id
       FROM ${table}
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [nodeId],
  );
  if (!existing.rows[0]) {
    throw new ApiException(404, `${nodeType}_not_found`, `Organisation ${nodeType} was not found.`);
  }
  await requireOrganisationProfileAuthority(client, nodeType, nodeId);

  try {
    const result = await client.query<OrganisationSubNodeRow>(
      `UPDATE ${table}
          SET name = $1
        WHERE id = $2::uuid
          AND tenant_id = bomi.current_tenant_id()
        RETURNING id, tenant_id, name, status, owner_user_account_id, updated_at`,
      [input.name, nodeId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(403, "permission_denied", "Permission is not granted.");
    }
    return row;
  } catch (error) {
    mapProfileDbError(error);
  }
}

export async function listOrganisationProfileHistory(client: SessionQueryClient) {
  const hasAdmin = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM access_permission_grants AS g
         JOIN permissions AS p ON p.id = g.permission_id
        WHERE g.tenant_id = bomi.current_tenant_id()
          AND g.actor_user_account_id = bomi.current_user_account_id()
          AND p.code IN ('access.manage_grants', 'shared.manage_organisation')
          AND g.status = 'active'
          AND (
            (g.scope_type = 'tenant' AND g.scope_id IS NULL)
            OR NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '') IS NULL
            OR bomi.scope_within_operating_business(g.scope_type, g.scope_id)
          )
     ) AS allowed`,
  );
  if (hasAdmin.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  return (
    await client.query(
      `SELECT id, tenant_id, actor_user_account_id, action, object_type, object_id, payload, occurred_at
         FROM audit_events
        WHERE tenant_id = bomi.current_tenant_id()
          AND action = 'update'
          AND object_type IN ('tenants', 'legal_entities', 'businesses', 'brands', 'branches', 'locations')
        ORDER BY occurred_at DESC, id DESC
        LIMIT 100`,
    )
  ).rows;
}
