import Link from "next/link";
import { redirect } from "next/navigation";
import { DataPanel } from "../../../../components/DataPanel";
import { PageHeader } from "../../../../components/PageHeader";
import { StaffOnboardingForm } from "../../../../components/StaffOnboardingForm";
import { TenantInviteForm } from "../../../../components/TenantInviteForm";
import { WorkforceMemberLinkForm } from "../../../../components/WorkforceMemberLinkForm";
import type { RoleTemplateSummary } from "../../../../components/RoleTemplateApplyForm";
import { apiGet } from "../../../../lib/api.server";
import { membersToOptions } from "../../../../lib/entity-options";
import {
  canAny,
  listNodes,
  listPermissions,
} from "../../../../lib/organisation.server";
import {
  mayProvisionTenantLogins,
  hasManageGrantsAtTenant,
} from "../../../../lib/onboarding-permissions";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function ManagementPeoplePage() {
  const [effective, nodes, members, directory, roleTemplates] = await Promise.all([
    listPermissions(),
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts"),
    apiGet<RoleTemplateSummary[]>("/api/v1/organisation/role-templates"),
  ]);

  const perms = effective.ok ? effective.data : [];
  const canManageEmployment = canAny(perms, "workforce.manage_employment", nodes);
  const canProvision = mayProvisionTenantLogins(perms);
  const canAccessGrants = hasManageGrantsAtTenant(perms);

  if (!canManageEmployment && !canProvision) {
    redirect("/management");
  }

  const memberRows = members.ok ? members.data : [];
  const unlinkedMembers = memberRows.filter(
    (row) => row.user_account_id == null || row.user_account_id === "",
  );
  const userRows = directory.ok ? directory.data : [];
  const userOptions = userRows.map((row) => ({
    id: String(row.id),
    label: String(row.display_label ?? row.id),
  }));
  const unlinkedMemberOptions = membersToOptions(unlinkedMembers);

  const enrichedMembers = memberRows.map((row) => {
    const uid = row.user_account_id ? String(row.user_account_id) : "";
    const match = userOptions.find((option) => option.id === uid);
    return {
      ...row,
      login_label: match?.label ?? (uid ? uid : "—"),
    };
  });

  return (
    <main>
      <PageHeader
        title="People & logins"
        description="Connect Supabase logins to workforce records, invite administrators, and onboard staff with optional role templates."
      />
      <p className="text-sm">
        <Link href="/management" className="underline">
          Back to management
        </Link>
        {canAccessGrants ? (
          <>
            {" · "}
            <Link href="/management/access" className="underline">
              Access &amp; permissions
            </Link>
          </>
        ) : null}
      </p>

      <div className="mt-6">
        <DataPanel
          title="Staff and login linkage"
          result={members.ok ? { ok: true, data: enrichedMembers } : members}
          columns={["legal_name", "status", "login_label", "scope_type", "scope_id"]}
          empty="No staff records visible."
        />
      </div>

      {canProvision ? (
        <section className="mt-8">
          <TenantInviteForm />
        </section>
      ) : null}

      {canManageEmployment ? (
        <>
          <section className="mt-8 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
            <h2 className="text-lg font-semibold">Link login to existing staff</h2>
            <p className="mt-1 text-sm text-[var(--bomi-muted)]">
              One-time link. A login cannot be replaced once set on a workforce member.
            </p>
            <div className="mt-4">
              <WorkforceMemberLinkForm
                memberOptions={unlinkedMemberOptions}
                userOptions={userOptions}
              />
            </div>
          </section>

          <StaffOnboardingForm
            nodes={nodes}
            roleTemplates={roleTemplates.ok ? roleTemplates.data : []}
          />
        </>
      ) : null}
    </main>
  );
}