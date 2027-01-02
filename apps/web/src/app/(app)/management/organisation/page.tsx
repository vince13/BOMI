import { DataPanel, Unavailable } from "../../../../components/DataPanel";
import { PageHeader } from "../../../../components/PageHeader";
import {
  OrganisationProfileManager,
  type BusinessProfileView,
  type LegalEntityProfileView,
  type SubNodeProfileView,
  type TenantProfileView,
} from "../../../../components/management/OrganisationProfileManager";
import { apiGet } from "../../../../lib/api.server";
import {
  canManageOrganisationProfileAtScope,
  hasOrganisationProfileAdminAnywhere,
  hasTenantRootLifecycleAuthority,
} from "../../../../lib/onboarding-permissions";
import { listPermissions } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

function formatAuditSummary(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "–";
  const record = payload as Record<string, unknown>;
  const changed = Array.isArray(record.changed_fields)
    ? record.changed_fields.map((value) => String(value))
    : [];
  if (changed.length === 0) return "Updated";
  const prev =
    record.previous_values && typeof record.previous_values === "object"
      ? (record.previous_values as Record<string, unknown>)
      : {};
  return changed
    .map((field) => `${field}: ${String(prev[field] ?? "—")} → ${String(record[field] ?? "—")}`)
    .join("; ");
}

export default async function ManagementOrganisationPage() {
  const [
    tenantRes,
    legalEntitiesRes,
    businessesRes,
    brandsRes,
    branchesRes,
    locationsRes,
    permissionsRes,
    authSessionRes,
  ] = await Promise.all([
    apiGet<{
      id: string;
      legal_name: string;
      status: string;
      display_time_zone: string;
      display_time_zone_label: string;
    }>("/api/v1/organisation/tenant"),
    apiGet<JsonRecord[]>("/api/v1/organisation/legal-entities"),
    apiGet<JsonRecord[]>("/api/v1/organisation/businesses"),
    apiGet<JsonRecord[]>("/api/v1/organisation/brands"),
    apiGet<JsonRecord[]>("/api/v1/organisation/branches"),
    apiGet<JsonRecord[]>("/api/v1/organisation/locations"),
    listPermissions(),
    apiGet<{ operatingBusinessId: string | null }>("/api/v1/auth/session"),
  ]);

  if (!tenantRes.ok) {
    return <Unavailable result={tenantRes} />;
  }

  const perms = permissionsRes.ok ? permissionsRes.data : [];
  const showHistory = hasOrganisationProfileAdminAnywhere(perms);
  const historyRes = showHistory
    ? await apiGet<JsonRecord[]>("/api/v1/organisation/profile-history")
    : null;

  const canManageLifecycle = hasTenantRootLifecycleAuthority(perms);
  const tenant: TenantProfileView = {
    ...tenantRes.data,
    canEdit: canManageOrganisationProfileAtScope(perms, "tenant", null),
    canManageLifecycle,
  };

  const leRows = legalEntitiesRes.ok ? legalEntitiesRes.data : [];
  const leNameById = new Map(leRows.map((row) => [String(row.id), String(row.name ?? row.id)]));
  const legalEntities: LegalEntityProfileView[] = leRows.map((row) => {
    const id = String(row.id);
    return {
      id,
      name: String(row.name ?? ""),
      registration_number:
        row.registration_number == null ? null : String(row.registration_number),
      jurisdiction: row.jurisdiction == null ? null : String(row.jurisdiction),
      status: String(row.status ?? "active"),
      canEdit: canManageOrganisationProfileAtScope(perms, "legal_entity", id),
    };
  });

  const operatingBusinessId = authSessionRes.ok ? authSessionRes.data.operatingBusinessId : null;
  const bizRows = businessesRes.ok ? businessesRes.data : [];
  const bizNameById = new Map(bizRows.map((row) => [String(row.id), String(row.name ?? row.id)]));
  const businesses: BusinessProfileView[] = bizRows.map((row) => {
    const id = String(row.id);
    const legalEntityId = String(row.legal_entity_id ?? "");
    const inOperatingContext = !operatingBusinessId || operatingBusinessId === id;
    return {
      id,
      legal_entity_id: legalEntityId,
      legalEntityName: leNameById.get(legalEntityId) ?? "Legal entity",
      name: String(row.name ?? ""),
      profile_summary: row.profile_summary == null ? null : String(row.profile_summary),
      contact_email: row.contact_email == null ? null : String(row.contact_email),
      contact_phone: row.contact_phone == null ? null : String(row.contact_phone),
      status: String(row.status ?? "active"),
      canEdit:
        inOperatingContext &&
        canManageOrganisationProfileAtScope(perms, "business", id),
      canManageLifecycle,
    };
  });

  const branchBizById = new Map(
    (branchesRes.ok ? branchesRes.data : []).map((row) => [
      String(row.id),
      String(row.business_id ?? ""),
    ]),
  );

  const subNodes: SubNodeProfileView[] = [
    ...(brandsRes.ok ? brandsRes.data : []).map((row) => {
      const id = String(row.id);
      const businessId = String(row.business_id ?? "");
      const inOperatingContext = !operatingBusinessId || operatingBusinessId === businessId;
      return {
        id,
        kind: "brand" as const,
        businessName: bizNameById.get(businessId) ?? "Business",
        name: String(row.name ?? ""),
        status: String(row.status ?? "active"),
        canEdit:
          inOperatingContext &&
          canManageOrganisationProfileAtScope(perms, "brand", id, businessId),
      };
    }),
    ...(branchesRes.ok ? branchesRes.data : []).map((row) => {
      const id = String(row.id);
      const businessId = String(row.business_id ?? "");
      const inOperatingContext = !operatingBusinessId || operatingBusinessId === businessId;
      return {
        id,
        kind: "branch" as const,
        businessName: bizNameById.get(businessId) ?? "Business",
        name: String(row.name ?? ""),
        status: String(row.status ?? "active"),
        canEdit:
          inOperatingContext &&
          canManageOrganisationProfileAtScope(perms, "branch", id, businessId),
      };
    }),
    ...(locationsRes.ok ? locationsRes.data : []).map((row) => {
      const id = String(row.id);
      const branchId = String(row.branch_id ?? "");
      const businessId = branchBizById.get(branchId) ?? null;
      const inOperatingContext = !operatingBusinessId || operatingBusinessId === businessId;
      return {
        id,
        kind: "location" as const,
        businessName: (businessId ? bizNameById.get(businessId) : null) ?? "Business",
        name: String(row.name ?? ""),
        status: String(row.status ?? "active"),
        canEdit:
          inOperatingContext &&
          canManageOrganisationProfileAtScope(perms, "location", id, businessId),
      };
    }),
  ];

  const activeOperatingBusinessName = operatingBusinessId
    ? (bizNameById.get(operatingBusinessId) ?? null)
    : null;

  const historyDisplay =
    historyRes && historyRes.ok
      ? {
          ok: true as const,
          data: historyRes.data.map((row) => ({
            entity: String(row.object_type ?? "").replaceAll("_", " "),
            changes: formatAuditSummary(row.payload),
            occurred_at: row.occurred_at,
          })),
        }
      : historyRes;

  return (
    <main>
      <PageHeader
        eyebrow="Management"
        title="Organisation & business profiles"
        description="View and update your organisation (tenant), registered legal entities, and operating business profiles. Changes are audited and strictly scoped."
      />
      <OrganisationProfileManager
        tenant={tenant}
        legalEntities={legalEntities}
        businesses={businesses}
        subNodes={subNodes}
        activeOperatingBusinessName={activeOperatingBusinessName}
      />
      {historyDisplay ? (
        <section className="mt-10" aria-label="Profile change audit history">
          <DataPanel
            title="Profile change history"
            description="Audited profile updates within your authorised administrative scope."
            result={historyDisplay}
            columns={[
              { key: "entity", label: "Entity" },
              { key: "changes", label: "Changes" },
              { key: "occurred_at", label: "When" },
            ]}
            empty="No profile updates recorded yet."
          />
        </section>
      ) : null}
    </main>
  );
}
