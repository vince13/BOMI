import { apiGet } from "../../../lib/api.server";
import {
  hasManageGrantsAtAnyScope,
  mayProvisionTenantLogins,
} from "../../../lib/onboarding-permissions";
import { can, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { ContentSection } from "../../../components/ContentSection";
import { PageHeader } from "../../../components/PageHeader";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { SurfaceCard } from "../../../components/SurfaceCard";
import {
  ReplaceAssignmentForm,
  type AssignmentChoice,
} from "../../../components/ReplaceAssignmentForm";
import {
  WorkforceEditableTable,
  type WorkforceStatusPartition,
} from "../../../components/management/WorkforceEditableTable";
import type { ScopedNameEntry } from "../../../lib/api-form-validation";
import type { JsonRecord } from "../../../lib/records";
import {
  filterActiveWorkforceStructure,
  isActiveEmployment,
  isActiveStaffMember,
} from "../../../lib/workforce-active";
import { ManagementReturnBanner } from "../../../components/management/ManagementReturnBanner";
import {
  MANAGEMENT_WORKFORCE_ANCHORS,
  sanitizeManagementReturnPath,
} from "../../../lib/management-workforce-links";
export const dynamic = "force-dynamic";

const workforceArchivedStatus: WorkforceStatusPartition = {
  statusKey: "status",
  activeValues: ["active"],
  archiveValues: ["archived"],
  restoreValue: "active",
};

const employmentArchivedStatus: WorkforceStatusPartition = {
  statusKey: "status",
  activeValues: ["active"],
  archiveValues: ["suspended", "ended"],
  restoreValue: "active",
};

const assignmentArchivedStatus: WorkforceStatusPartition = {
  statusKey: "status",
  activeValues: ["active"],
  archiveValues: ["ended"],
  restoreValue: "active",
};

export default async function ManagementWorkspace({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const returnHref = sanitizeManagementReturnPath(
    typeof sp.return === "string" ? sp.return : undefined,
  );
  const [
    nodes,
    permissionResult,
    directory,
    departments,
    teams,
    positions,
    members,
    employments,
    assignments,
    tasks,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<JsonRecord[]>("/api/v1/workforce/departments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/teams"),
    apiGet<JsonRecord[]>("/api/v1/workforce/positions"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    apiGet<JsonRecord[]>("/api/v1/workforce/employments"),
    apiGet<JsonRecord[]>("/api/v1/workforce/assignments"),
    apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
  ]);
  const permissions = permissionResult.ok ? permissionResult.data : [];
  const structureNodes = nodes.filter((node) =>
    can(permissions, "workforce.manage_structure", node),
  );
  const employmentNodes = nodes.filter((node) =>
    can(permissions, "workforce.manage_employment", node),
  );
  const outstanding = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const directoryUserOptions =
    directory.ok && mayProvisionTenantLogins(permissions)
      ? directory.data.map((row) => ({
          id: String(row.id),
          label: String(row.display_label ?? row.id),
        }))
      : [];

  const nodeLabel = new Map(nodes.map((node) => [node.id, node.name]));
  const userLabel = new Map(
    (directory.ok ? directory.data : []).map((row) => [
      String(row.id),
      String(row.display_label ?? row.id),
    ]),
  );
  const memberLabel = new Map(
    (members.ok ? members.data : []).map((row) => [
      String(row.id),
      String(row.legal_name ?? row.id),
    ]),
  );
  const departmentLabel = new Map(
    (departments.ok ? departments.data : []).map((row) => [
      String(row.id),
      String(row.name ?? row.id),
    ]),
  );
  const teamLabel = new Map(
    (teams.ok ? teams.data : []).map((row) => [String(row.id), String(row.name ?? row.id)]),
  );
  const positionLabel = new Map(
    (positions.ok ? positions.data : []).map((row) => [String(row.id), String(row.name ?? row.id)]),
  );
  const employmentMember = new Map(
    (employments.ok ? employments.data : []).map((row) => [
      String(row.id),
      String(row.workforce_member_id ?? ""),
    ]),
  );

  const short = (id: unknown) => (id ? `${String(id).slice(0, 8)}…` : "–");
  const scopeText = (type: unknown, id: unknown) =>
    String(type) === "tenant"
      ? "Tenant-wide"
      : `${String(type).replace(/_/g, " ")} · ${nodeLabel.get(String(id)) ?? short(id)}`;
  const loginText = (id: unknown) =>
    !id ? "Not linked" : (userLabel.get(String(id)) ?? `Linked login ${short(id)}`);
  const staffText = (id: unknown) => memberLabel.get(String(id)) ?? short(id);
  const departmentText = (id: unknown) =>
    id ? (departmentLabel.get(String(id)) ?? `Department ${short(id)}`) : "–";
  const teamText = (id: unknown) => (id ? (teamLabel.get(String(id)) ?? `Team ${short(id)}`) : "–");
  const positionText = (id: unknown) =>
    id ? (positionLabel.get(String(id)) ?? `Position ${short(id)}`) : "–";
  const assignmentStaff = (employmentId: unknown) =>
    staffText(employmentMember.get(String(employmentId)) ?? employmentId);
  const assignmentChoices: AssignmentChoice[] = (assignments.ok ? assignments.data : [])
    .filter((row) => row.status === "active")
    .map((row) => ({
      id: String(row.id),
      label: [
        assignmentStaff(row.employment_id),
        row.position_id ? positionText(row.position_id) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      detail: [
        scopeText(row.scope_type, row.scope_id),
        row.department_id ? departmentText(row.department_id) : null,
        row.team_id ? teamText(row.team_id) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      scopeType: String(row.scope_type) as AssignmentChoice["scopeType"],
      scopeId: String(row.scope_id),
    }));
  const activeDepartments = departments.ok
    ? filterActiveWorkforceStructure(departments.data)
    : [];
  const activeTeams = teams.ok ? filterActiveWorkforceStructure(teams.data) : [];
  const activePositions = positions.ok ? filterActiveWorkforceStructure(positions.data) : [];

  const scopedOptions = (rows: JsonRecord[]) =>
    filterActiveWorkforceStructure(rows).map((row) => ({
      id: String(row.id),
      label: String(row.name ?? row.id),
      scope_type: String(row.scope_type ?? ""),
      scope_id: String(row.scope_id ?? ""),
    }));

  const departmentOptions = activeDepartments.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.id),
    detail: scopeText(row.scope_type, row.scope_id),
  }));
  const memberOptions = (members.ok ? members.data : [])
    .filter(isActiveStaffMember)
    .map((row) => ({
      id: String(row.id),
      label: String(row.legal_name ?? row.id),
      detail: `${String(row.status ?? "–")} · ${scopeText(row.scope_type, row.scope_id)}`,
    }));
  const employmentOptions = (employments.ok ? employments.data : [])
    .filter(isActiveEmployment)
    .map((row) => ({
      id: String(row.id),
      label: staffText(row.workforce_member_id),
      detail: `Employment · ${String(row.status ?? "–")} · ${scopeText(row.scope_type, row.scope_id)}`,
    }));
  const enrich = (
    result: typeof departments,
    map: (row: JsonRecord) => JsonRecord,
  ): typeof departments => (result.ok ? { ok: true, data: result.data.map(map) } : result);

  const teamOptions = activeTeams.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.id),
    detail: row.department_id ? departmentText(row.department_id) : undefined,
  }));
  const scopedNameEntries = (rows: JsonRecord[]): ScopedNameEntry[] =>
    filterActiveWorkforceStructure(rows).map((row) => ({
      value: String(row.name ?? ""),
      scopeType: String(row.scope_type ?? ""),
      scopeId: String(row.scope_id ?? ""),
    }));

  const positionOptions = activePositions.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.id),
    detail: row.department_id ? departmentText(row.department_id) : undefined,
  }));

  const departmentForm = (
    <ApiForm
      title="New department"
      endpoint="/api/bomi/workforce/departments"
      nodes={structureNodes}
      fields={[
        {
          name: "name",
          label: "Department name",
          required: true,
          type: "text",
          help: "Shown in lists and pickers. Example: Bakery.",
        },
        {
          name: "parentDepartmentId",
          label: "Parent department (optional)",
          type: "entity",
          entityOptions: departmentOptions,
          help: "Only for sub-departments. Must be at the same level and place.",
        },
      ]}
      submitLabel="Create department"
      uniqueNames={[
        {
          field: "name",
          existing: scopedNameEntries(departments.ok ? departments.data : []),
        },
      ]}
    />
  );
  const teamForm = (
    <ApiForm
      title="New team"
      endpoint="/api/bomi/workforce/teams"
      nodes={structureNodes}
      fields={[
        {
          name: "name",
          label: "Team name",
          required: true,
          type: "text",
          help: "Example: Morning bakery team.",
        },
        {
          name: "departmentId",
          label: "Department",
          required: true,
          type: "entity",
          entityOptions: departmentOptions,
          help: "A team belongs to one department at the same level and place.",
        },
      ]}
      submitLabel="Create team"
      uniqueNames={[
        { field: "name", existing: scopedNameEntries(teams.ok ? teams.data : []) },
      ]}
    />
  );
  const positionForm = (
    <ApiForm
      title="New position"
      endpoint="/api/bomi/workforce/positions"
      nodes={structureNodes}
      fields={[
        {
          name: "name",
          label: "Position name",
          required: true,
          type: "text",
          help: "Example: Head baker.",
        },
        {
          name: "responsibility",
          label: "Responsibility",
          required: true,
          type: "text",
          help: "One sentence on what this role is accountable for.",
        },
        {
          name: "departmentId",
          label: "Department (optional)",
          type: "entity",
          entityOptions: departmentOptions,
          help: "Leave blank if the position applies across departments.",
        },
      ]}
      submitLabel="Create position"
      uniqueNames={[
        { field: "name", existing: scopedNameEntries(positions.ok ? positions.data : []) },
      ]}
    />
  );
  const staffForm = (
    <ApiForm
      title="New staff member"
      endpoint="/api/bomi/workforce/members"
      nodes={employmentNodes}
      fields={[
        {
          name: "legalName",
          label: "Legal name",
          required: true,
          help: "As it should appear in staff lists.",
        },
        ...(directoryUserOptions.length > 0
          ? [
              {
                name: "userAccountId",
                label: "Linked login (optional)",
                type: "entity" as const,
                entityOptions: directoryUserOptions,
                help: "Link an existing login. Invite new people from People & team.",
              },
            ]
          : []),
        {
          name: "status",
          label: "Status",
          type: "select",
          options: ["active", "archived"],
          defaultValue: "active",
          help: "Active staff can be assigned work; archived staff stay in history.",
        },
      ]}
      hidden={{ status: "active" }}
      submitLabel="Add staff"
    />
  );
  const employmentForm = (
    <ApiForm
      title="New employment"
      endpoint="/api/bomi/workforce/employments"
      nodes={employmentNodes}
      fields={[
        {
          name: "workforceMemberId",
          label: "Staff member",
          required: true,
          type: "entity",
          entityOptions: memberOptions,
          help:
            memberOptions.length === 0
              ? "No staff visible to select."
              : "The staff record this employment belongs to.",
        },
        {
          name: "status",
          label: "Employment status",
          type: "select",
          options: ["active", "suspended", "ended"],
          defaultValue: "active",
          help: "Active, suspended or ended.",
        },
      ]}
      submitLabel="Record employment"
    />
  );
  const assignmentForm = (
    <ApiForm
      title="New work assignment"
      endpoint="/api/bomi/workforce/assignments"
      nodes={employmentNodes}
      fields={[
        {
          name: "employmentId",
          label: "Employment record",
          required: true,
          type: "entity",
          entityOptions: employmentOptions,
          help: "The employment you are placing into a department.",
        },
        {
          name: "departmentId",
          label: "Department",
          required: true,
          type: "entity",
          entityOptions: departmentOptions,
          help: "Required. Department, team and position must be at the same level and place.",
        },
        {
          name: "teamId",
          label: "Team (optional)",
          type: "entity",
          entityOptions: teamOptions,
          help: "Must belong to the chosen department.",
        },
        {
          name: "positionId",
          label: "Position (optional)",
          type: "entity",
          entityOptions: positionOptions,
          help: "Must be at the same level and place as the employment.",
        },
      ]}
      hidden={{ status: "active" }}
      submitLabel="Assign"
    />
  );

  return (
    <main>
      <PageHeader
        title="Management"
        description="Organisation structure, staff, and outstanding workflow tasks. Active lists are for day-to-day work; use each table’s Archive tab for retired records and restore when needed."
      />
      {returnHref ? <ManagementReturnBanner returnHref={returnHref} /> : null}
      <section aria-label="Management shortcuts" className="mb-6 grid gap-3 sm:grid-cols-3">
        <QuickActionLink
          href="/management/organisation"
          label="Organisation & profiles"
          description="View and edit tenant, legal entity, and operating business profiles."
        />
        <QuickActionLink
          href="/management/people"
          label="People & team"
          description="Invite logins, add staff, link accounts, and apply role templates."
        />
        {hasManageGrantsAtAnyScope(permissions) ? (
          <QuickActionLink
            href="/management/access"
            label="Access & permissions"
            description="Grants, role templates, and effective permissions preview."
          />
        ) : (
          <SurfaceCard className="border-dashed">
            <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
              Access administration needs <code>access.manage_grants</code> at a business or
              tenant scope. Contact your administrator if you expected this shortcut.
            </p>
          </SurfaceCard>
        )}
      </section>
      <section className="mb-8 grid gap-4 sm:grid-cols-3">
        <Stat
          label="Active staff"
          value={
            members.ok
              ? String(members.data.filter((row) => row.status === "active").length)
              : "Unavailable"
          }
        />
        <Stat
          label="Active assignments"
          value={
            assignments.ok
              ? String(assignments.data.filter((row) => row.status === "active").length)
              : "Unavailable"
          }
        />
        <Stat
          label="Submitted tasks"
          value={tasks.ok ? String(outstanding.length) : "Unavailable"}
        />
      </section>
      <ContentSection title="Organisation structure">
        <WorkforceEditableTable
          title="Departments"
          resource="departments"
          editable={structureNodes.length > 0}
          editFields={[
            { key: "name", type: "text" },
            { key: "status", type: "select", options: ["active", "archived"] },
          ]}
          create={
            structureNodes.length > 0
              ? { label: "Add department", form: departmentForm }
              : undefined
          }
          result={enrich(departments, (row) => ({
            ...row,
            parent_label: departmentText(row.parent_department_id),
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={["name", "status", "parent_label", "scope_label", "created_at"]}
          statusPartition={workforceArchivedStatus}
        />
        <WorkforceEditableTable
          title="Teams"
          resource="teams"
          editable={structureNodes.length > 0}
          editFields={[
            { key: "name", type: "text" },
            { key: "status", type: "select", options: ["active", "archived"] },
          ]}
          create={structureNodes.length > 0 ? { label: "Add team", form: teamForm } : undefined}
          result={enrich(teams, (row) => ({
            ...row,
            department_label: departmentText(row.department_id),
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={["name", "status", "department_label", "scope_label", "created_at"]}
          statusPartition={workforceArchivedStatus}
        />
        <WorkforceEditableTable
          title="Positions"
          resource="positions"
          editable={structureNodes.length > 0}
          editFields={[
            { key: "name", type: "text" },
            { key: "responsibility", type: "textarea" },
            { key: "status", type: "select", options: ["active", "archived"] },
          ]}
          create={
            structureNodes.length > 0 ? { label: "Add position", form: positionForm } : undefined
          }
          result={enrich(positions, (row) => ({
            ...row,
            department_label: departmentText(row.department_id),
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={["name", "responsibility", "status", "department_label", "scope_label"]}
          statusPartition={workforceArchivedStatus}
        />
      </ContentSection>
      <ContentSection title="People & assignments">
        <WorkforceEditableTable
          anchorId={MANAGEMENT_WORKFORCE_ANCHORS.members}
          title="Staff"
          resource="members"
          editable={employmentNodes.length > 0}
          showLoginLinkHint
          editFields={[
            { key: "legal_name", type: "text" },
            { key: "status", type: "select", options: ["active", "archived"] },
          ]}
          create={
            employmentNodes.length > 0 ? { label: "Add staff member", form: staffForm } : undefined
          }
          result={enrich(members, (row) => ({
            ...row,
            login_label: loginText(row.user_account_id),
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={["legal_name", "status", "login_label", "scope_label", "created_at", "updated_at"]}
          statusPartition={workforceArchivedStatus}
        />
        <WorkforceEditableTable
          title="Employments"
          resource="employments"
          editable={employmentNodes.length > 0}
          editFields={[{ key: "status", type: "select", options: ["active", "suspended", "ended"] }]}
          create={
            employmentNodes.length > 0
              ? { label: "Add employment", form: employmentForm }
              : undefined
          }
          result={enrich(employments, (row) => ({
            ...row,
            staff_label: staffText(row.workforce_member_id),
            evidence_label: row.evidence_object_id ? "Attached" : "–",
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={["staff_label", "status", "evidence_label", "scope_label", "created_at"]}
          statusPartition={employmentArchivedStatus}
          emptyArchive="No ended or suspended employments. Those statuses appear here, separate from active staff."
        />
        <WorkforceEditableTable
          anchorId={MANAGEMENT_WORKFORCE_ANCHORS.assignments}
          title="Work assignments"
          resource="assignments"
          editable={employmentNodes.length > 0}
          editFields={[{ key: "status", type: "select", options: ["active", "ended"] }]}
          create={
            employmentNodes.length > 0
              ? { label: "Add work assignment", form: assignmentForm }
              : undefined
          }
          result={enrich(assignments, (row) => ({
            ...row,
            staff_label: assignmentStaff(row.employment_id),
            department_label: departmentText(row.department_id),
            team_label: teamText(row.team_id),
            position_label: positionText(row.position_id),
            scope_label: scopeText(row.scope_type, row.scope_id),
          }))}
          columns={[
            "staff_label",
            "department_label",
            "team_label",
            "position_label",
            "status",
            "scope_label",
          ]}
          statusPartition={assignmentArchivedStatus}
          emptyArchive="No ended assignments. Ended rows are kept here for history and stay out of the active list."
        />
      </ContentSection>
      {employmentNodes.length > 0 ? (
        <ContentSection
          title="Assignment changes"
          description="Move a person to a new department, team, position or scope. The old assignment is kept as ended history."
        >
          <div
            id={MANAGEMENT_WORKFORCE_ANCHORS.assignmentReplace}
            className="scroll-mt-24"
          >
            <ReplaceAssignmentForm
              assignments={assignmentChoices}
              nodes={employmentNodes}
              positions={scopedOptions(positions.ok ? positions.data : [])}
              departments={scopedOptions(departments.ok ? departments.data : [])}
              teams={scopedOptions(teams.ok ? teams.data : [])}
            />
          </div>
        </ContentSection>
      ) : null}
      <ContentSection title="Outstanding workflow">
        <DataPanel
          title="Submitted tasks"
          className="mt-0"
          result={
            tasks.ok
              ? {
                  ok: true,
                  data: outstanding.map((row) => ({
                    ...row,
                    submitter_label: loginText(row.submitted_by),
                    assignee_label: row.assignee_user_account_id
                      ? loginText(row.assignee_user_account_id)
                      : "Unassigned",
                    scope_label: scopeText(row.scope_type, row.scope_id),
                  })),
                }
              : tasks
          }
          columns={["title", "submitter_label", "assignee_label", "scope_label", "updated_at"]}
          empty="No submitted tasks are visible."
        />
      </ContentSection>
      {structureNodes.length === 0 && employmentNodes.length === 0 ? (
        <SurfaceCard className="mt-10 border-dashed">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">
            Structure & staffing is read-only for your role
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            Creating departments, teams, positions, staff, employments or assignments needs{" "}
            <code>workforce.manage_structure</code> or <code>workforce.manage_employment</code> at a
            specific business or location. Your current grants do not include one of those at a
            visible node. Ask a tenant administrator to apply a role template at the business.
          </p>
        </SurfaceCard>
      ) : null}
    </main>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <SurfaceCard className="bg-[color-mix(in_srgb,var(--bomi-ink)_4%,var(--bomi-surface-raised))] shadow-none">
      <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--bomi-text-muted)]">
        {label}
      </h2>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[var(--bomi-ink)] tabular-nums">
        {value}
      </p>
    </SurfaceCard>
  );
}
