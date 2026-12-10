import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import {
  hasManageGrantsAtTenant,
  mayProvisionTenantLogins,
} from "../../../lib/onboarding-permissions";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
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
        description="Departments, staff, employment, assignments, tasks and outstanding actions. No operational score is invented; current counts are only shown for available records."
      />
      <section
        aria-label="Management shortcuts"
        className="mt-4 grid gap-3 sm:grid-cols-2"
      >
        <Link
          href="/management/people"
          className="rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 no-underline hover:border-[var(--bomi-ink)]"
        >
          <h2 className="text-base font-semibold">People &amp; team</h2>
          <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
            Invite logins, add staff (e.g. Ndidi), link accounts, apply role templates.
          </p>
        </Link>
        {hasManageGrantsAtTenant(permissions) ? (
          <Link
            href="/management/access"
            className="rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 no-underline hover:border-[var(--bomi-ink)]"
          >
            <h2 className="text-base font-semibold">Access &amp; permissions</h2>
            <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
              Grants, role templates, and effective permissions preview.
            </p>
          </Link>
        ) : (
          <article className="rounded-xl border border-dashed border-[var(--bomi-border)] p-4 text-sm text-[var(--bomi-text-muted)]">
            Access administration requires tenant-wide <code>access.manage_grants</code>. Ask an
            administrator if this card is missing after sign-in.
          </article>
        )}
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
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
      <DataPanel
        title="Departments"
        result={departments}
        columns={["name", "status", "parent_department_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Teams"
        result={teams}
        columns={["name", "status", "department_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Positions"
        result={positions}
        columns={["name", "responsibility", "status", "department_id"]}
      />
      <DataPanel
        title="Staff"
        result={members}
        columns={["legal_name", "status", "user_account_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Employments"
        result={employments}
        columns={["workforce_member_id", "status", "evidence_object_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Work assignments"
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
      <DataPanel
        title="Outstanding actions"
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
    </main>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-sm">{label}</h2>
      <p className="mt-2 text-2xl">{value}</p>
    </article>
  );
}
