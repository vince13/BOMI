import { apiGet } from "../../../lib/api.server";
import {
  hasManageGrantsAtTenant,
  mayProvisionTenantLogins,
} from "../../../lib/onboarding-permissions";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { ContentSection } from "../../../components/ContentSection";
import { RecordPanel } from "../../../components/RecordPanel";
import { PageHeader } from "../../../components/PageHeader";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { SurfaceCard } from "../../../components/SurfaceCard";
import type { JsonRecord } from "../../../lib/records";
import { departmentsToOptions, membersToOptions } from "../../../lib/entity-options";
export const dynamic = "force-dynamic";
export default async function ManagementWorkspace() {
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
  const outstanding = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const memberOptions = members.ok ? membersToOptions(members.data) : [];
  const employmentOptions = employments.ok
    ? employments.data.map((row) => ({
        id: String(row.id),
        label: `Employment ${String(row.workforce_member_id ?? row.id).slice(0, 8)}…`,
        detail: row.status ? String(row.status) : undefined,
      }))
    : [];
  const departmentOptions = departments.ok ? departmentsToOptions(departments.data) : [];
  const directoryUserOptions =
    directory.ok && mayProvisionTenantLogins(permissions)
      ? directory.data.map((row) => ({
          id: String(row.id),
          label: String(row.display_label ?? row.id),
        }))
      : [];
  return (
    <main>
      <PageHeader
        title="Management"
        description="Organisation structure, staff, and outstanding workflow tasks. Counts reflect records you can access."
      />
      <section aria-label="Management shortcuts" className="mb-6 grid gap-3 sm:grid-cols-2">
        <QuickActionLink
          href="/management/people"
          label="People & team"
          description="Invite logins, add staff, link accounts, and apply role templates."
        />
        {hasManageGrantsAtTenant(permissions) ? (
          <QuickActionLink
            href="/management/access"
            label="Access & permissions"
            description="Grants, role templates, and effective permissions preview."
          />
        ) : (
          <SurfaceCard className="border-dashed">
            <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
              Access administration needs tenant-wide <code>access.manage_grants</code>. Contact your
              administrator if you expected this shortcut.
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
        <DataPanel
          title="Departments"
          className="mt-0"
          result={departments}
          columns={["name", "status", "parent_department_id", "scope_type", "scope_id"]}
        />
        <DataPanel
          title="Teams"
          className="mt-0"
          result={teams}
          columns={["name", "status", "department_id", "scope_type", "scope_id"]}
        />
        <DataPanel
          title="Positions"
          className="mt-0"
          result={positions}
          columns={["name", "responsibility", "status", "department_id"]}
        />
      </ContentSection>
      <ContentSection title="People & assignments">
        <DataPanel
          title="Staff"
          className="mt-0"
          result={members}
          columns={["legal_name", "status", "user_account_id", "scope_type", "scope_id"]}
        />
        <DataPanel
          title="Employments"
          className="mt-0"
          result={employments}
          columns={["workforce_member_id", "status", "evidence_object_id", "scope_type", "scope_id"]}
        />
        <DataPanel
          title="Work assignments"
          className="mt-0"
          result={assignments}
          columns={[
            "employment_id",
            "department_id",
            "team_id",
            "position_id",
            "status",
            "scope_type",
            "scope_id",
          ]}
        />
      </ContentSection>
      <ContentSection title="Outstanding workflow">
        <DataPanel
          title="Submitted tasks"
          className="mt-0"
          result={tasks.ok ? { ok: true, data: outstanding } : tasks}
          columns={[
            "title",
            "submitted_by",
            "assignee_user_account_id",
            "scope_type",
            "scope_id",
            "updated_at",
          ]}
          empty="No submitted tasks are visible."
        />
      </ContentSection>
      {(canAny(permissions, "workforce.manage_structure", nodes) ||
        canAny(permissions, "workforce.manage_employment", nodes)) && (
        <RecordPanel title="Structure & staffing" description="Quick forms; use People for invites and login linking." className="mt-10">
      {canAny(permissions, "workforce.manage_structure", nodes) && (
        <ApiForm
          title="Create department"
          endpoint="/api/bomi/workforce/departments"
          nodes={nodes}
          fields={[{ name: "name", label: "Department name", required: true, type: "text" }]}
          submitLabel="Create department"
        />
      )}
      {canAny(permissions, "workforce.manage_employment", nodes) && (
        <ApiForm
          title="Add staff"
          endpoint="/api/bomi/workforce/members"
          nodes={nodes}
          fields={[
            { name: "legalName", label: "Legal name", required: true },
            ...(directoryUserOptions.length > 0
              ? [
                  {
                    name: "userAccountId",
                    label: "Linked login (optional)",
                    type: "entity" as const,
                    entityOptions: directoryUserOptions,
                  },
                ]
              : []),
            {
              name: "status",
              label: "Status",
              type: "select",
              options: ["active", "archived"],
              defaultValue: "active",
            },
          ]}
          hidden={{ status: "active" }}
          submitLabel="Add staff"
        />
      )}
      {canAny(permissions, "workforce.manage_employment", nodes) && (
        <ApiForm
          title="Record employment"
          endpoint="/api/bomi/workforce/employments"
          nodes={nodes}
          fields={[
            {
              name: "workforceMemberId",
              label: "Staff member",
              required: true,
              type: "entity",
              entityOptions: memberOptions,
              help: memberOptions.length === 0 ? "No staff visible to select." : undefined,
            },
            {
              name: "status",
              label: "Employment status",
              type: "select",
              options: ["active", "suspended", "ended"],
              defaultValue: "active",
            },
          ]}
          submitLabel="Record employment"
        />
      )}
      {canAny(permissions, "workforce.manage_employment", nodes) && (
        <ApiForm
          title="Assign staff"
          endpoint="/api/bomi/workforce/assignments"
          nodes={nodes}
          fields={[
            {
              name: "employmentId",
              label: "Employment record",
              required: true,
              type: "entity",
              entityOptions: employmentOptions,
            },
            {
              name: "departmentId",
              label: "Department",
              required: true,
              type: "entity",
              entityOptions: departmentOptions,
              help: "Department, team and position must align at the same node.",
            },
          ]}
          hidden={{ status: "active" }}
          submitLabel="Assign"
        />
      )}
        </RecordPanel>
      )}
    </main>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <SurfaceCard>
      <h2 className="text-sm font-medium text-[var(--bomi-text-muted)]">{label}</h2>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[var(--bomi-ink)]">{value}</p>
    </SurfaceCard>
  );
}
