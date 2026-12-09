import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "../../../../components/ApiForm";
import { AccessGrantsTable } from "../../../../components/AccessGrantsTable";
import { DataPanel } from "../../../../components/DataPanel";
import { PageHeader } from "../../../../components/PageHeader";
import { apiGet } from "../../../../lib/api.server";
import {
  buildNodeLabelMap,
  buildPermissionLabelMap,
  buildUserLabelMap,
  enrichAccessGrants,
} from "../../../../lib/access-admin.server";
import { hasManageGrantsAtTenant } from "../../../../lib/onboarding-permissions";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function ManagementAccessPage() {
  const [effective, nodes, catalogue, directory, accessGrants, moduleGrants] =
    await Promise.all([
      listPermissions(),
      listNodes(),
      apiGet<JsonRecord[]>("/api/v1/organisation/permissions"),
      apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
      apiGet<JsonRecord[]>("/api/v1/organisation/access-grants"),
      apiGet<JsonRecord[]>("/api/v1/organisation/module-access-grants"),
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

  const userOptions = userRows.map((row) => ({
    id: String(row.id),
    label: String(row.display_label ?? row.id),
    detail: row.status ? String(row.status) : undefined,
  }));
  const permissionOptions = permissionRows.map((row) => ({
    id: String(row.id),
    label: String(row.code),
  }));

  const canRevoke = hasManageGrantsAtTenant(perms);

  return (
    <main>
      <PageHeader
        title="Access & permissions"
        description="Assign permission grants at exact organisational scopes. You can only delegate permissions you already hold. Module access grants are listed for review; industry permissions use module grant tables."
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
          result={
            accessGrants.ok ? { ok: true, data: enrichedAccess } : accessGrants
          }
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

      <DataPanel
        title="Module access grants (read-only list)"
        result={moduleGrants}
        columns={[
          "actor_user_account_id",
          "source_module",
          "target_module",
          "action",
          "scope_type",
          "scope_id",
          "status",
        ]}
        empty="No module access grants visible."
      />

      <p className="mt-4 text-sm text-[var(--bomi-muted)]">
        Industry operational grants (F&B, finance, etc.) use separate grant tables and will be
        managed via role templates in the next steps.
      </p>
    </main>
  );
}