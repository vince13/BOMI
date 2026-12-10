import { redirect } from "next/navigation";
import { DataTable } from "../../../../components/DataTable";
import { PageHeader } from "../../../../components/PageHeader";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { ContentSection } from "../../../../components/ContentSection";
import { RecordPanel } from "../../../../components/RecordPanel";
import { StaffOnboardingForm } from "../../../../components/StaffOnboardingForm";
import { TenantInviteForm } from "../../../../components/TenantInviteForm";
import { WorkforceMemberLinkForm } from "../../../../components/WorkforceMemberLinkForm";
import { FormCard } from "../../../../components/FormCard";
import type { RoleTemplateSummary } from "../../../../components/RoleTemplateApplyForm";
import { apiGet } from "../../../../lib/api.server";
import { membersToOptions } from "../../../../lib/entity-options";
import { canAny, listNodes, listPermissions } from "../../../../lib/organisation.server";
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

  const showRecordPanel = canProvision || canManageEmployment;

  return (
    <main className={showRecordPanel ? "pb-24 lg:pb-0" : undefined}>
      <PageBreadcrumbs items={[{ href: "/management", label: "Management" }, { href: "/management/people", label: "People" }]} />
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

      <ContentSection title="Team directory" description="Staff records and linked login labels.">
        <DataTable
          title="Staff and login linkage"
          className="mt-0"
          result={members.ok ? { ok: true, data: enrichedMembers } : members}
          columns={[
            { key: "legal_name", label: "Name" },
            { key: "status", label: "Status" },
            { key: "login_label", label: "Login" },
            { key: "scope_type", label: "Scope" },
          ]}
          empty="No staff records visible. Add staff below when authorised."
        />
      </ContentSection>

      {showRecordPanel ? (
        <RecordPanel
          title="People actions"
          description="Invites and onboarding are checked on the server at your selected scope."
          className="mt-10"
        >
          {canProvision ? <TenantInviteForm /> : null}
          {canManageEmployment ? (
            <>
              <FormCard
                title="Link login to existing staff"
                description="One-time link. A login cannot be replaced once set on a workforce member."
              >
                <WorkforceMemberLinkForm
                  memberOptions={unlinkedMemberOptions}
                  userOptions={userOptions}
                />
              </FormCard>
              <StaffOnboardingForm
                nodes={nodes}
                roleTemplates={roleTemplates.ok ? roleTemplates.data : []}
              />
            </>
          ) : null}
        </RecordPanel>
      ) : null}
    </main>
  );
}