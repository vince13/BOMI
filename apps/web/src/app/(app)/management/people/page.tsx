import { redirect } from "next/navigation";
import { StaffLinkageTable } from "../../../../components/management/StaffLinkageTable";
import { PageHeader } from "../../../../components/PageHeader";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { ContentSection } from "../../../../components/ContentSection";
import { RecordPanel } from "../../../../components/RecordPanel";
import { InvitePersonForm, type InvitePositionRow } from "../../../../components/InvitePersonForm";
import { WorkforceMemberLinkForm } from "../../../../components/WorkforceMemberLinkForm";
import { FormCard } from "../../../../components/FormCard";
import type { RoleTemplateSummary } from "../../../../components/RoleTemplateApplyForm";
import { apiGet } from "../../../../lib/api.server";
import { membersToOptions } from "../../../../lib/entity-options";
import { can, canAny, listNodes, listPermissions } from "../../../../lib/organisation.server";
import {
  mayProvisionTenantLogins,
  hasManageGrantsAtTenant,
} from "../../../../lib/onboarding-permissions";
import type { JsonRecord } from "../../../../lib/records";
import {
  filterActiveWorkforceStructure,
  isActiveStaffMember,
} from "../../../../lib/workforce-active";
import Link from "next/link";
import {
  nodesWithinOperatingBusiness,
  readSessionOperatingBusinessId,
} from "../../../../lib/operating-business-scope.server";

export const dynamic = "force-dynamic";

export default async function ManagementPeoplePage() {
  const [
    effective,
    nodes,
    members,
    directory,
    roleTemplates,
    positions,
    departments,
    teams,
    catalogue,
    employments,
    assignments,
  ] = await Promise.all([
    listPermissions(),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<RoleTemplateSummary[]>("/api/v1/organisation/role-templates"),
    apiGet<JsonRecord[]>("/api/v1/workforce/positions"),
    apiGet<JsonRecord[]>("/api/v1/workforce/departments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/teams"),
    apiGet<JsonRecord[]>("/api/v1/organisation/permissions"),
    apiGet<JsonRecord[]>("/api/v1/workforce/employments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/assignments"),
  ]);

  const perms = effective.ok ? effective.data : [];
  const canReadWorkforce = canAny(perms, "workforce.read", nodes);
  const canManageEmployment = canAny(perms, "workforce.manage_employment", nodes);
  const canProvision = mayProvisionTenantLogins(perms);
  const canAccessGrants = hasManageGrantsAtTenant(perms);
  const operatingBusinessId = await readSessionOperatingBusinessId();
  const scopedNodes = nodesWithinOperatingBusiness(nodes, operatingBusinessId);
  const inviteNodes = scopedNodes.filter((node) =>
    can(perms, "workforce.manage_employment", node),
  );
  const grantNodes = scopedNodes.filter((node) => can(perms, "access.manage_grants", node));
  const structureNodes = scopedNodes.filter((node) =>
    can(perms, "workforce.manage_structure", node),
  );
  const defaultInviteScope =
    operatingBusinessId &&
    inviteNodes.some((node) => node.scopeType === "business" && node.id === operatingBusinessId)
      ? { type: "business" as const, id: operatingBusinessId }
      : undefined;
  const permissionOptions = catalogue.ok
    ? catalogue.data.map((row) => ({
        id: String(row.id),
        code: String(row.code),
        name: String(row.name ?? row.code),
        description: String(row.description ?? "No description recorded."),
        dutyScope: row.duty_scope ? String(row.duty_scope) : undefined,
        grantable: row.grantable !== false,
      }))
    : [];

  if (!canReadWorkforce && !canManageEmployment && !canProvision) {
    redirect("/management");
  }

  const memberRows = members.ok ? members.data : [];
  const activeMemberRows = memberRows.filter(isActiveStaffMember);
  const archivedMemberCount = memberRows.length - activeMemberRows.length;
  const unlinkedMembers = activeMemberRows.filter(
    (row) => row.user_account_id == null || row.user_account_id === "",
  );
  const userRows = directory.ok ? directory.data : [];
  const userOptions = userRows.map((row) => ({
    id: String(row.id),
    label: String(row.display_label ?? row.id),
  }));
  const unlinkedMemberOptions = membersToOptions(unlinkedMembers);

  const positionNameById = new Map(
    (positions.ok ? positions.data : []).map((row) => [String(row.id), String(row.name ?? row.id)]),
  );
  const memberByEmployment = new Map(
    (employments.ok ? employments.data : []).map((row) => [
      String(row.id),
      String(row.workforce_member_id ?? ""),
    ]),
  );
  const roleLabelById = new Map(
    (roleTemplates.ok ? roleTemplates.data : []).map((template) => [template.id, template.label]),
  );
  const roleByMember = new Map(
    (employments.ok ? employments.data : [])
      .filter((row) => row.role_template_id)
      .map((row) => [
        String(row.workforce_member_id),
        roleLabelById.get(String(row.role_template_id)) ?? String(row.role_template_id),
      ]),
  );
  const positionByMember = new Map<string, string>();
  for (const assignment of assignments.ok ? assignments.data : []) {
    if (assignment.status !== "active" || !assignment.position_id) continue;
    const memberId = memberByEmployment.get(String(assignment.employment_id ?? ""));
    if (!memberId) continue;
    positionByMember.set(
      memberId,
      positionNameById.get(String(assignment.position_id)) ?? "Position recorded",
    );
  }
  const enrichedMembers = activeMemberRows.map((row) => {
    const uid = row.user_account_id ? String(row.user_account_id) : "";
    const match = userOptions.find((option) => option.id === uid);
    return {
      ...row,
      login_label: match?.label ?? (uid ? uid : "–"),
      position_label: positionByMember.get(String(row.id)) ?? "–",
      role_label: roleByMember.get(String(row.id)) ?? "–",
    };
  });

  const showRecordPanel = canProvision || canManageEmployment;
  const positionRows: InvitePositionRow[] = filterActiveWorkforceStructure(
    positions.ok ? positions.data : [],
  ).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? row.id),
    responsibility: row.responsibility ? String(row.responsibility) : undefined,
    scope_type: String(row.scope_type ?? ""),
    scope_id: String(row.scope_id ?? ""),
  }));
  const scopedRows = (result: typeof departments) =>
    filterActiveWorkforceStructure(result.ok ? result.data : []).map((row) => ({
      id: String(row.id),
      name: String(row.name ?? row.id),
      scope_type: String(row.scope_type ?? ""),
      scope_id: String(row.scope_id ?? ""),
    }));

  return (
    <main className={showRecordPanel ? "pb-24 lg:pb-0" : undefined}>
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/people", label: "People" },
        ]}
      />
      <PageHeader
        title="People & logins"
        description="Invite administrators, onboard staff, and link Supabase logins to workforce records. Role templates can apply permissions in one step."
      />
      {canAccessGrants ? (
        <p className="-mt-4 mb-6 text-sm text-[var(--bomi-text-muted)]">
          Need to change permissions? Open{" "}
          <a href="/management/access" className="font-medium text-[var(--bomi-copper)]">
            Access & permissions
          </a>
          .
        </p>
      ) : null}

      <ContentSection
        title="Team directory"
        description="Read-only roster of active staff. Use “Where to change” on each row for the workspace that owns that update."
      >
        {archivedMemberCount > 0 ? (
          <p className="mb-4 text-sm text-[var(--bomi-text-muted)]">
            {archivedMemberCount} archived staff record{archivedMemberCount === 1 ? "" : "s"} hidden
            here. Open{" "}
            <Link href="/management" className="font-medium text-[var(--bomi-copper)]">
              Management → Staff → Archive
            </Link>{" "}
            to review or restore.
          </p>
        ) : null}
        <StaffLinkageTable
          result={members.ok ? { ok: true, data: enrichedMembers } : members}
          empty="No staff records visible. Add staff below when authorised."
          editHints={{
            canEditStaffStatus: canManageEmployment,
            canEditAssignments: canManageEmployment,
            canEditAccess: canAccessGrants,
            canLinkLoginOnPeople: canManageEmployment,
          }}
        />
      </ContentSection>

      {showRecordPanel ? (
        <RecordPanel
          title="People actions"
          description="Invites and onboarding are checked on the server at your selected scope."
          className="mt-10"
        >
          {canProvision && canManageEmployment ? (
            <InvitePersonForm
              nodes={inviteNodes}
              grantNodes={grantNodes}
              positions={positionRows}
              departments={scopedRows(departments)}
              teams={scopedRows(teams)}
              roleTemplates={roleTemplates.ok ? roleTemplates.data : []}
              permissions={permissionOptions}
              structureNodes={structureNodes}
              defaultScope={defaultInviteScope}
            />
          ) : (
            <p className="text-sm text-[var(--bomi-text-muted)]">
              Inviting a new person needs both tenant login provisioning and employment management
              at the selected scope. Ask an administrator to add the missing authority.
            </p>
          )}
          {canManageEmployment ? (
            <FormCard
              id="link-login"
              title="Link login to existing staff"
              description="One-time link. A login cannot be replaced once set on a workforce member."
            >
              <WorkforceMemberLinkForm
                memberOptions={unlinkedMemberOptions}
                userOptions={userOptions}
              />
            </FormCard>
          ) : null}
        </RecordPanel>
      ) : null}
    </main>
  );
}
