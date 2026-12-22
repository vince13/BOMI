import { apiGet } from "./api.server";
import type { JsonRecord } from "./records";
import { hasManageGrantsAtTenant } from "./onboarding-permissions";
import type { EffectivePermission } from "./organisation.server";
import { buildUserAccountLabelMap } from "./workflow-directory-labels";

/** Resolve onboarding session owners and reviewers to workforce/directory names. */
export async function loadOnboardingUserLabels(permissions: readonly EffectivePermission[]) {
  const members = await apiGet<JsonRecord[]>("/api/v1/workforce/members");
  const directoryResult = hasManageGrantsAtTenant(permissions)
    ? await apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts")
    : null;
  return buildUserAccountLabelMap(
    members.ok ? members.data : [],
    directoryResult?.ok ? directoryResult.data : [],
  );
}