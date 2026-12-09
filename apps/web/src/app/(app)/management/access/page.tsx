import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "../../../../components/ApiForm";
import { AccessGrantsTable } from "../../../../components/AccessGrantsTable";
import { DataPanel } from "../../../../components/DataPanel";
import { EffectivePermissionsPreview } from "../../../../components/EffectivePermissionsPreview";
import { ModuleGrantsTable } from "../../../../components/ModuleGrantsTable";
import { PageHeader } from "../../../../components/PageHeader";
import {
  RoleTemplateApplyForm,
  type RoleTemplateSummary,
} from "../../../../components/RoleTemplateApplyForm";
import { apiGet } from "../../../../lib/api.server";
import {
  buildNodeLabelMap,
  buildPermissionLabelMap,
  buildUserLabelMap,
  enrichAccessGrants,
  enrichModuleAccessGrants,
  filterGrantAuditEvents,
  INDUSTRY_MODULE_OPTIONS,
} from "../../../../lib/access-admin.server";
import {
  hasAuditReadAtTenant,
  hasManageGrantsAtTenant,
} from "../../../../lib/onboarding-permissions";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import { enrichRowLabels } from "../../../../lib/display-rows";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function ManagementAccessPage() {
  const [
    effective,
    nodes,
    catalogue,
    directory,
    accessGrants,
    moduleGrants,
    moduleActivations,
    roleTemplates,
  ] = await Promise.all([
    listPermissions(),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/organisation/permissions"),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<JsonRecord[]>("/api/v1/organisation/access-grants"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-access-grants"),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-activations"),
    apiGet<RoleTemplateSummary[]>("/api/v1/organisation/role-templates"),
  ]);

  const perms = effective.ok ? effective.data : [];
  if (!hasManageGrantsAtTenant(perms)) {
    redirect("/management");
  }

  const permissionRows = catalogue.ok ? catalogue.data : [];
  const userRows = directory.ok ? directory.data : [];
  const permMap = buildPermissionLabelMap(permissionRows);
  const userMap = buildUserLabelMap(userRows);
  const nodeMap = buildNodeLabelMap(nodes);

  const enrichedAccess: JsonRecord[] = accessGrants.ok
    ? enrichAccessGrants(accessGrants.data, permMap, userMap, nodeMap)
    : [];
  const enrichedModule: JsonRecord[] = moduleGrants.ok
    ? enrichModuleAccessGrants(moduleGrants.data, userMap, nodeMap)
    : [];

  const businessNodes = nodes.filter((node) => node.scopeType === "business");
  const activeModulesAtBusiness = new Set(
    (moduleActivations.ok ? moduleActivations.data : [])
      .filter((row) => row.status === "active" && row.scope_type === "business")
      .map((row) => `${row.scope_id}:${row.module_code}`),
  );

  const userOptions = userRows.map((row) => ({
    id: String(row.id),
    label: String(row.display_label ?? row.id),
    detail: row.status ? String(row.status) : undefined,
  }));
  const permissionOptions = permissionRows.map((row) => ({
    id: String(row.id),
    label: String(row.code),
  }));
  const businessOptions = businessNodes.map((node) => ({
    id: node.id,
    label: node.name,
  }));

  const canRevoke = hasManageGrantsAtTenant(perms);
  const showGrantAudit = hasAuditReadAtTenant(perms);
  const auditResult = showGrantAudit
    ? await apiGet<JsonRecord[]>("/api/v1/audit/events")
    : null;
  const grantAuditRows =
    auditResult?.ok === true
      ? enrichRowLabels(filterGrantAuditEvents(auditResult.data), [
          {
            sourceKey: "actor_user_account_id",
            targetKey: "actor_label",
            lookup: userMap,
          },
        ])
      : [];

  return (
    <main>
      <PageHeader
        title="Access & permissions"
        description="Assign access and cross-module grants at exact organisational scopes. Delegation rules and row-level security are enforced by the API."
      />
      <p className="text-sm">
        <Link href="/management" className="underline">
          Back to management
        </Link>
      </p>

      <section className="mt-6">
        <h2 className="text-lg font-semibold">Organisation nodes</h2>
        <p className="mt-1 text-sm text-[var(--bomi-muted)]">
          Scopes available for grant assignment in this tenant.
        </p>
        <ul className="mt-3 list-inside list-disc text-sm">
          <li>Tenant-wide (whole organisation)</li>
          {nodes.map((node) => (
            <li key={node.id}>
              {node.name} — {node.scopeType}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Access permission grants</h2>
        <AccessGrantsTable
          result={accessGrants.ok ? { ok: true, data: enrichedAccess } : accessGrants}
          canRevoke={canRevoke}
        />
      </section>

      <ApiForm
        title="Grant access permission"
        description="Creates an active row in access_permission_grants. The API enforces delegation rules."
        endpoint="/api/bomi/organisation/access-grants"
        nodes={nodes}
        scope
        allowTenantScope
        fields={[
          {
            name: "actorUserAccountId",
            label: "User account",
            required: true,
            type: "entity",
            entityOptions: userOptions,
            help: userOptions.length === 0 ? "No directory users visible." : undefined,
          },
          {
            name: "permissionId",
            label: "Permission",
            required: true,
            type: "entity",
            entityOptions: permissionOptions,
          },
        ]}
        submitLabel="Grant permission"
        testId="access-grant-create"
      />

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Module access grants</h2>
        <p className="mt-1 text-sm text-[var(--bomi-muted)]">
          Cross-module read/write between activated industry modules at a business node. Does not
          grant finance, inventory, or other operational permissions.
        </p>
        <ModuleGrantsTable
          result={moduleGrants.ok ? { ok: true, data: enrichedModule } : moduleGrants}
          canRevoke={canRevoke}
        />
      </section>

      <ApiForm
        title="Grant module access"
        description="Both modules should be active at the chosen business. The server rejects unknown scopes and self-grants."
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
            options: INDUSTRY_MODULE_OPTIONS.map((m) => m.id),
          },
          {
            name: "targetModule",
            label: "Target module",
            required: true,
            type: "select",
            options: INDUSTRY_MODULE_OPTIONS.map((m) => m.id),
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
      {businessNodes.length > 0 && moduleActivations.ok ? (
        <p className="mt-2 text-sm text-[var(--bomi-muted)]">
          Active module activations are recorded for{" "}
          {moduleActivations.data.filter((r) => r.status === "active").length} row(s). Pick a
          business scope where both source and target modules are active (
          {activeModulesAtBusiness.size} business/module pairings).
        </p>
      ) : null}

      <RoleTemplateApplyForm
        templates={roleTemplates.ok ? roleTemplates.data : []}
        userOptions={userOptions}
        businessOptions={businessOptions}
      />

      <EffectivePermissionsPreview userOptions={userOptions} businessOptions={businessOptions} />

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Grant change audit</h2>
        {showGrantAudit ? (
          <DataPanel
            title="Recent grant-related audit events"
            result={{ ok: true, data: grantAuditRows.slice(0, 50) }}
            columns={["occurred_at", "action", "object_type", "object_id", "actor_label"]}
            empty="No grant audit events are visible."
          />
        ) : (
          <p className="mt-2 text-sm text-[var(--bomi-muted)]">
            Grant audit listing requires tenant <span className="font-mono">audit.read</span> in
            addition to grant administration.
          </p>
        )}
      </section>

      <p className="mt-4 text-sm text-[var(--bomi-muted)]">
        Role templates write to the correct per-module grant tables (finance, F&B, workflow, etc.).
        Business templates require <span className="font-mono">access.manage_grants</span> at that
        business node to succeed, not only tenant-wide administration.
      </p>
    </main>
  );
}