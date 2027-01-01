import { redirect } from "next/navigation";
import { ApiForm } from "../../../../components/ApiForm";
import { AccessGrantForm } from "../../../../components/AccessGrantForm";
import { AccessGrantsTable } from "../../../../components/AccessGrantsTable";
import { ContentSection } from "../../../../components/ContentSection";
import { EffectivePermissionsPreview } from "../../../../components/EffectivePermissionsPreview";
import { AccessScopesOverview } from "../../../../components/management/AccessScopesOverview";
import { GrantAuditEventsTable } from "../../../../components/management/GrantAuditEventsTable";
import {
  MembershipStatusPanel,
  type MembershipRow,
} from "../../../../components/MembershipStatusPanel";
import { ModuleGrantsTable } from "../../../../components/ModuleGrantsTable";
import { PageHeader } from "../../../../components/PageHeader";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { RecordPanel } from "../../../../components/RecordPanel";
import {
  RoleTemplateApplyForm,
  type RoleTemplateSummary,
} from "../../../../components/RoleTemplateApplyForm";
import { Callout } from "../../../../components/Callout";
import { ManagementReturnBanner } from "../../../../components/management/ManagementReturnBanner";
import { sanitizeManagementReturnPath } from "../../../../lib/management-workforce-links";
import { apiGet } from "../../../../lib/api.server";
import {
  buildNodeLabelMap,
  buildPermissionDutyScopeMap,
  buildPermissionLabelMap,
  buildUserEmailMap,
  buildUserLabelMap,
  buildPermissionCatalogMap,
  directoryRowsWithEmail,
  enrichAccessGrants,
  enrichGrantAuditEvents,
  enrichModuleAccessGrants,
  enrichModuleActivationHistory,
  filterGrantAuditEvents,
  INDUSTRY_MODULE_OPTIONS,
} from "../../../../lib/access-admin.server";
import {
  canManageGrantsAtScope,
  hasAuditReadAtTenant,
  hasManageGrantsAtTenant,
} from "../../../../lib/onboarding-permissions";
import { can, listNodes, listPermissions } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";
import Link from "next/link";
import {
  businessNodesForOperatingContext,
  nodesWithinOperatingBusiness,
  readSessionOperatingBusinessId,
} from "../../../../lib/operating-business-scope.server";
import {
  activeModulesForScope,
  eligibleIndustryModuleIds,
  moduleAccessEligibleForScope,
  permissionEligibleForBusinessActivities,
} from "../../../../lib/module-eligibility";
import {
  RegisteredActivitiesPanel,
  type ActivityHistoryEntry,
  type ActivationRow,
} from "../../../../components/management/RegisteredActivitiesPanel";

export const dynamic = "force-dynamic";

export default async function ManagementAccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const returnHref = sanitizeManagementReturnPath(
    typeof sp.return === "string" ? sp.return : undefined,
  );
  const [
    effective,
    nodes,
    catalogue,
    directory,
    accessGrants,
    modulePermissionGrants,
    moduleGrants,
    moduleActivations,
    moduleHistoryResult,
    roleTemplates,
    assignments,
    employments,
    positions,
    members,
    memberships,
    session,
  ] = await Promise.all([
    listPermissions(),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/organisation/permissions"),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<JsonRecord[]>("/api/v1/organisation/access-grants"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-permission-grants"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-access-grants"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-activations"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-activations/history"),
    apiGet<RoleTemplateSummary[]>("/api/v1/organisation/role-templates"),
    apiGet<JsonRecord[]>("/api/v1/workforce/assignments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/employments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/positions"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    apiGet<MembershipRow[]>("/api/v1/organisation/directory/memberships"),
    apiGet<{ userAccountId: string }>("/api/v1/auth/session"),
  ]);

  const perms = effective.ok ? effective.data : [];
  const operatingBusinessId = await readSessionOperatingBusinessId();
  const scopedHierarchyNodes = nodesWithinOperatingBusiness(nodes, operatingBusinessId);
  const canManageGrantsAtTenant = hasManageGrantsAtTenant(perms);

  const manageGrantScopes = perms
    .filter(
      (permission) =>
        permission.code === "access.manage_grants" &&
        permission.scope_type !== "tenant" &&
        permission.scope_id != null,
    )
    .map((permission) => `${permission.scope_type}:${permission.scope_id}`);
  const canManageGrantsAnywhere =
    canManageGrantsAtTenant ||
    manageGrantScopes.some((key) => {
      if (!operatingBusinessId) return true;
      const [scopeType, scopeId] = key.split(":");
      if (scopeType === "business") return scopeId === operatingBusinessId;
      if (scopeType === "legal_entity") return false;
      return scopedHierarchyNodes.some(
        (node) => node.scopeType === scopeType && node.id === scopeId,
      );
    });
  if (!canManageGrantsAnywhere) {
    redirect("/management");
  }

  const permissionRows = catalogue.ok ? catalogue.data : [];
  const userRows = directory.ok ? directory.data : [];
  const permMap = buildPermissionLabelMap(permissionRows);
  const permCatalog = buildPermissionCatalogMap(permissionRows);
  const permDutyScopeMap = buildPermissionDutyScopeMap(permissionRows);
  const userMap = buildUserLabelMap(userRows);
  const userEmailMap = buildUserEmailMap(userRows);
  const nodeMap = buildNodeLabelMap(nodes);
  const nodeByScopeKey = new Map(
    nodes.map((node) => [`${node.scopeType}:${node.id}`, node] as const),
  );

  const activationRows: ActivationRow[] = (moduleActivations.ok ? moduleActivations.data : [])
    .map((row) => ({
      id: String(row.id ?? ""),
      module_code: row.module_code == null ? undefined : String(row.module_code),
      scope_type: row.scope_type == null ? undefined : String(row.scope_type),
      scope_id: row.scope_id == null ? undefined : String(row.scope_id),
      status: row.status == null ? undefined : String(row.status),
    }))
    .filter((row) => row.id.length > 0);

  const owningBusinessForScope = (scopeType: string, scopeId: string | null): string | null => {
    if (!scopeId) return null;
    if (scopeType === "business") return scopeId;
    if (scopeType === "brand" || scopeType === "branch" || scopeType === "location") {
      return (
        nodeByScopeKey.get(`${scopeType}:${scopeId}`)?.businessId ?? operatingBusinessId ?? null
      );
    }
    return null;
  };
  const canManageAtScope = (scopeType: string, scopeId: string | null): boolean =>
    canManageGrantsAtScope(perms, scopeType, scopeId);
  const decoratePermissionGrantRows = (rows: JsonRecord[]): JsonRecord[] =>
    rows.map((row) => {
      const scopeType = String(row.scope_type ?? "");
      const scopeId = row.scope_id == null ? null : String(row.scope_id);
      const owningBusinessId = owningBusinessForScope(scopeType, scopeId);
      const active = activeModulesForScope(activationRows, scopeType, scopeId, owningBusinessId);
      const code = String(row.permission_code ?? row.code ?? "");
      const dutyScope = typeof row.duty_scope === "string" ? row.duty_scope : undefined;
      const ineligible =
        String(row.status) === "active" &&
        !permissionEligibleForBusinessActivities(code, active, dutyScope);
      return {
        ...row,
        ineligible,
        can_revoke: String(row.status) === "active" && canManageAtScope(scopeType, scopeId),
        within_operating_business:
          operatingBusinessId != null && owningBusinessId === operatingBusinessId,
      };
    });
  const decorateModuleGrantRows = (rows: JsonRecord[]): JsonRecord[] =>
    rows.map((row) => {
      const scopeType = String(row.scope_type ?? "");
      const scopeId = row.scope_id == null ? null : String(row.scope_id);
      const owningBusinessId = owningBusinessForScope(scopeType, scopeId);
      const eligible = moduleAccessEligibleForScope(
        String(row.source_module ?? ""),
        String(row.target_module ?? ""),
        activationRows,
        scopeType,
        scopeId,
        owningBusinessId,
      );
      return {
        ...row,
        ineligible: String(row.status) === "active" && !eligible,
        can_revoke: String(row.status) === "active" && canManageAtScope(scopeType, scopeId),
        within_operating_business:
          operatingBusinessId != null && owningBusinessId === operatingBusinessId,
      };
    });

  const enrichedAccess: JsonRecord[] = decoratePermissionGrantRows(
    accessGrants.ok
      ? enrichAccessGrants(
          accessGrants.data,
          permMap,
          userMap,
          userEmailMap,
          nodeMap,
          permDutyScopeMap,
        )
      : [],
  );
  const enrichedModulePermissions: JsonRecord[] = decoratePermissionGrantRows(
    modulePermissionGrants.ok
      ? enrichAccessGrants(
          modulePermissionGrants.data,
          permMap,
          userMap,
          userEmailMap,
          nodeMap,
          permDutyScopeMap,
        )
      : [],
  );
  const enrichedModule: JsonRecord[] = decorateModuleGrantRows(
    moduleGrants.ok ? enrichModuleAccessGrants(moduleGrants.data, userMap, nodeMap) : [],
  );
  const moduleHistory: ActivityHistoryEntry[] | undefined = moduleHistoryResult.ok
    ? enrichModuleActivationHistory(
        moduleHistoryResult.data,
        userMap,
        userEmailMap,
        nodeMap,
      ).map((row) => ({
        id: row.id == null ? undefined : String(row.id),
        module_code: row.module_code == null ? undefined : String(row.module_code),
        module_label: row.module_label == null ? undefined : String(row.module_label),
        scope_summary: row.scope_summary == null ? undefined : String(row.scope_summary),
        actor_label: row.actor_label == null ? undefined : String(row.actor_label),
        actor_email: row.actor_email == null ? null : String(row.actor_email),
        action: row.action == null ? undefined : String(row.action),
        occurred_at:
          typeof row.occurred_at === "string" || row.occurred_at instanceof Date
            ? row.occurred_at
            : undefined,
        previous_status: row.previous_status == null ? null : String(row.previous_status),
        status_after: row.status_after == null ? undefined : String(row.status_after),
        status_transition:
          row.status_transition == null ? undefined : String(row.status_transition),
      }))
    : undefined;

  const positionById = new Map(
    (positions.ok ? positions.data : []).map((row) => [String(row.id), String(row.name ?? row.id)]),
  );
  const memberByEmployment = new Map(
    (employments.ok ? employments.data : []).map((row) => [
      String(row.id),
      String(row.workforce_member_id ?? ""),
    ]),
  );
  const memberByUser = new Map(
    (members.ok ? members.data : [])
      .filter((row) => row.user_account_id)
      .map((row) => [String(row.user_account_id), String(row.id)]),
  );
  const roleLabelById = new Map(
    (roleTemplates.ok ? roleTemplates.data : []).map((template) => [template.id, template.label]),
  );
  const roleByUser: Record<string, string> = {};
  for (const employment of employments.ok ? employments.data : []) {
    if (!employment.role_template_id) continue;
    const memberId = String(employment.workforce_member_id ?? "");
    const userId = [...memberByUser.entries()].find(([, id]) => id === memberId)?.[0];
    if (!userId) continue;
    roleByUser[userId] =
      roleLabelById.get(String(employment.role_template_id)) ?? String(employment.role_template_id);
  }
  const positionByUser: Record<string, string> = {};
  for (const assignment of assignments.ok ? assignments.data : []) {
    if (assignment.status !== "active" || !assignment.position_id) continue;
    const member = memberByEmployment.get(String(assignment.employment_id ?? ""));
    if (!member) continue;
    const userId = [...memberByUser.entries()].find(([, memberId]) => memberId === member)?.[0];
    if (!userId) continue;
    positionByUser[userId] =
      positionById.get(String(assignment.position_id)) ?? "Position recorded";
  }

  const businessNodes = businessNodesForOperatingContext(
    scopedHierarchyNodes.filter((node) => node.scopeType === "business"),
    operatingBusinessId,
  );
  const grantNodes = scopedHierarchyNodes.filter(
    (node) => canManageGrantsAtTenant || can(perms, "access.manage_grants", node),
  );
  const activeModulesAtBusiness = new Set(
    (moduleActivations.ok ? moduleActivations.data : [])
      .filter((row) => row.status === "active" && row.scope_type === "business")
      .map((row) => `${row.scope_id}:${row.module_code}`),
  );

  const directoryWithEmail = directoryRowsWithEmail(userRows);
  const userOptions = directoryWithEmail.map((row) => ({
    id: String(row.id),
    label: String(row.display_label ?? row.id),
    detail:
      [row.email ? String(row.email) : null, row.status ? String(row.status) : null]
        .filter(Boolean)
        .join(" · ") || undefined,
  }));
  const usersMissingEmailCount = userRows.length - directoryWithEmail.length;
  const permissionOptions = permissionRows.map((row) => ({
    id: String(row.id),
    code: String(row.code),
    name: String(row.name ?? row.code),
    description: String(row.description ?? "No description recorded."),
    dutyScope: row.duty_scope ? String(row.duty_scope) : undefined,
    grantable: row.grantable !== false,
  }));
  const businessOptions = businessNodes.map((node) => ({
    id: node.id,
    label: node.name,
  }));
  const grantBusinessOptions = grantNodes
    .filter((node) => node.scopeType === "business")
    .map((node) => ({ id: node.id, label: node.name }));

  const eligibleModuleIds =
    operatingBusinessId && moduleActivations.ok
      ? eligibleIndustryModuleIds(moduleActivations.data, operatingBusinessId)
      : [];
  const moduleGrantSelectOptions =
    eligibleModuleIds.length > 0
      ? eligibleModuleIds
      : INDUSTRY_MODULE_OPTIONS.map((moduleOption) => moduleOption.id);
  const defaultSourceModule = moduleGrantSelectOptions[0] ?? "food_and_beverage";
  const defaultTargetModule =
    moduleGrantSelectOptions.find((moduleId) => moduleId !== defaultSourceModule) ??
    moduleGrantSelectOptions[0] ??
    "hospitality";

  const canRevoke = canManageGrantsAnywhere;
  const canManageOperatingActivity =
    operatingBusinessId != null && canManageAtScope("business", operatingBusinessId);
  const ineligibleActiveGrantCount =
    operatingBusinessId && moduleActivations.ok
      ? [...enrichedAccess, ...enrichedModulePermissions, ...enrichedModule].filter(
          (row) => row.ineligible === true && row.within_operating_business === true,
        ).length
      : 0;
  const operatingBusinessLabel =
    businessNodes.find((node) => node.id === operatingBusinessId)?.name ?? "this business";
  const visibleRoleTemplates = (roleTemplates.ok ? roleTemplates.data : []).filter(
    (template) => canManageGrantsAtTenant || template.scopeKind !== "tenant",
  );
  const showGrantAudit = hasAuditReadAtTenant(perms);
  const auditResult = showGrantAudit ? await apiGet<JsonRecord[]>("/api/v1/audit/events") : null;
  const grantAuditRows =
    auditResult?.ok === true
      ? enrichGrantAuditEvents(
          filterGrantAuditEvents(auditResult.data),
          userMap,
          userEmailMap,
          permCatalog,
          nodeMap,
        )
      : [];

  return (
    <main>
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/access", label: "Access" },
        ]}
      />
      <PageHeader
        title="Access & permissions"
        description="Grant permissions and cross-module access at exact scopes. The API enforces delegation rules – nothing is implied from the UI."
      />
      {returnHref ? <ManagementReturnBanner returnHref={returnHref} /> : null}

      <ContentSection
        title="Scopes"
        description="Organisational places where permissions can be anchored. Tenant-wide sits above the hierarchy; grants at a business or location apply only there."
      >
        <AccessScopesOverview nodes={nodes} />
      </ContentSection>

      {operatingBusinessId && moduleActivations.ok ? (
        <ContentSection
          title="Registered activities"
          description="Industry modules this operating business is authorized to run. Distinct from individual permission grants below."
        >
          {ineligibleActiveGrantCount > 0 ? (
            <Callout tone="warn" title="Ineligible but active grants">
              {ineligibleActiveGrantCount} active grant
              {ineligibleActiveGrantCount === 1 ? "" : "s"} at {operatingBusinessLabel} or its
              lower scopes {ineligibleActiveGrantCount === 1 ? "is" : "are"} no longer eligible
              for the registered activities here. Rows are preserved for audit — revoke them
              explicitly in the grant tables below when remediation is required.
            </Callout>
          ) : null}
          <RegisteredActivitiesPanel
            businessId={operatingBusinessId}
            businessLabel={operatingBusinessLabel}
            activations={activationRows}
            canManage={canManageOperatingActivity}
            history={moduleHistory}
          />
        </ContentSection>
      ) : null}

      <ContentSection
        title="Access permission grants"
        description="One row per user. Expand to see every permission, scope and status; revoke individual credentials inside. Role labels are metadata; effective permissions remain authoritative."
      >
        {usersMissingEmailCount > 0 ? (
          <Callout tone="warn" title="Accounts without a login email">
            {usersMissingEmailCount} tenant member{usersMissingEmailCount === 1 ? "" : "s"}{" "}
            {usersMissingEmailCount === 1 ? "has" : "have"} no Supabase login email yet (invite not
            finished or auth not linked). New grants are limited to members with email; fix existing
            rows via{" "}
            <Link href="/management/people" className="font-medium text-[var(--bomi-copper)]">
              People &amp; team
            </Link>{" "}
            (invite or{" "}
            <Link href="/management/people#link-login" className="font-medium text-[var(--bomi-copper)]">
              link login
            </Link>
            )
            {canManageGrantsAtTenant ? " and resend invite under Membership status below." : "."}
          </Callout>
        ) : null}
        <AccessGrantsTable
          result={accessGrants.ok ? { ok: true, data: enrichedAccess } : accessGrants}
          canRevoke={canRevoke}
          positionByUser={positionByUser}
          roleByUser={roleByUser}
        />
      </ContentSection>

      <ContentSection
        title="Module permission grants"
        description="Industry-module permissions granted via Grant permissions (Food & beverage, Hospitality, Construction). Revoked grants stay on record but no longer authorize the user."
      >
        <AccessGrantsTable
          result={
            modulePermissionGrants.ok
              ? { ok: true, data: enrichedModulePermissions }
              : modulePermissionGrants
          }
          canRevoke={canRevoke}
          positionByUser={positionByUser}
          roleByUser={roleByUser}
          revokeResource="module-permission"
          emptyMessage="No module permission grants are visible for the selected operating context."
        />
      </ContentSection>

      {canManageGrantsAtTenant ? (
        <ContentSection
          title="Membership status"
          description="Suspend or revoke a login's tenant access, or reactivate it. The backend and RLS enforce the status on every request."
        >
          <MembershipStatusPanel
            memberships={memberships.ok ? memberships.data : []}
            currentUserId={session.ok ? session.data.userAccountId : ""}
          />
        </ContentSection>
      ) : null}

      <ContentSection
        title="Module access grants"
        description="Optional cross-module routes (for example Food & beverage → Hospitality). Your normal permissions live in Access permission grants above — module activation alone does not create rows here."
      >
        <ModuleGrantsTable
          result={moduleGrants.ok ? { ok: true, data: enrichedModule } : moduleGrants}
          canRevoke={canRevoke}
          emptyDetail="No cross-module grants yet. That is expected if you only use standard permission codes (workforce, inventory, commerce, and so on). Create a cross-module grant below when two activated modules at the same business must share data."
        />
        {businessNodes.length > 0 && moduleActivations.ok ? (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            {moduleActivations.data.filter((r) => r.status === "active").length} active module
            activation row(s); {activeModulesAtBusiness.size} business/module pairing(s) recorded —
            activations enable modules; they are not the same as grants in this table.
          </p>
        ) : null}
      </ContentSection>

      <ContentSection title="Effective permissions & audit">
        <EffectivePermissionsPreview
          userOptions={userOptions}
          businessOptions={businessOptions}
          defaultBusinessId={operatingBusinessId}
        />
        {showGrantAudit ? (
          <GrantAuditEventsTable
            result={{ ok: true, data: grantAuditRows.slice(0, 50) }}
            empty="No grant audit events are visible."
          />
        ) : (
          <Callout tone="info" title="Grant audit hidden">
            Listing grant audit events also requires tenant <code>audit.read</code>.
          </Callout>
        )}
      </ContentSection>

      <RecordPanel
        title="Grant actions"
        description="Each create is validated on the server. You cannot grant permissions you do not hold."
        className="mt-10"
      >
        <div data-testid="access-grant-create" className="mt-4">
          <AccessGrantForm
            userOptions={userOptions}
            permissions={permissionOptions}
            nodes={grantNodes}
            businessOptions={grantBusinessOptions}
            allowTenantScope={canManageGrantsAtTenant}
            moduleActivations={moduleActivations.ok ? moduleActivations.data : []}
          />
        </div>
        <ApiForm
          title="Grant module access"
          description={
            operatingBusinessId && eligibleModuleIds.length > 0
              ? `Only modules registered for the operating business are listed (${eligibleModuleIds.length} active). Both must be active at the chosen scope.`
              : "Both modules should be active at the chosen business."
          }
          endpoint="/api/bomi/organisation/module-access-grants"
          nodes={businessNodes}
          scope
          fields={[
            {
              name: "actorUserAccountId",
              label: "User account",
              required: true,
              type: "entity",
              entityOptions: userOptions,
            },
            {
              name: "sourceModule",
              label: "Source module",
              required: true,
              type: "select",
              options: moduleGrantSelectOptions,
              defaultValue: defaultSourceModule,
              help: "The module whose records are being shared.",
            },
            {
              name: "targetModule",
              label: "Target module",
              required: true,
              type: "select",
              options: moduleGrantSelectOptions,
              defaultValue: defaultTargetModule,
              help: "Must differ from the source. Both modules must be active at the selected business.",
            },
            {
              name: "action",
              label: "Action",
              required: true,
              type: "select",
              options: ["read", "write"],
              defaultValue: "read",
            },
          ]}
          submitLabel="Grant module access"
          testId="module-access-grant-create"
        />
        <RoleTemplateApplyForm
          templates={visibleRoleTemplates}
          userOptions={userOptions}
          businessOptions={grantBusinessOptions}
        />
      </RecordPanel>

      <p className="mt-6 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        Role templates write to the correct per-module grant tables. Business templates need{" "}
        <code>access.manage_grants</code> at that business node, not only tenant-wide
        administration.
      </p>
    </main>
  );
}
