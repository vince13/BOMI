import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export type BusinessLifecycleStatus = "active" | "suspended" | "archived";
export type TenantLifecycleStatus = "active" | "suspended";

export interface BusinessLifecyclePreview {
  businessId: string;
  businessName: string;
  currentStatus: BusinessLifecycleStatus;
  targetStatus: BusinessLifecycleStatus;
  transitionAllowed: boolean;
  alreadyAtTarget: boolean;
  isTerminalTarget: boolean;
  counts: {
    activeBusinessesTotal: number;
    activeBusinessesRemainingAfter: number;
    activeUsersWithGrants: number;
    activeStorefronts: number;
    publishedStorefronts: number;
    publishedRecruitmentOpenings: number;
    openWorkflowTasks: number;
  };
  willLeaveZeroActiveBusinesses: boolean;
  warnings: string[];
}

export interface BusinessLifecycleTransitionResult {
  ok: true;
  id: string;
  status: BusinessLifecycleStatus;
  previousStatus: BusinessLifecycleStatus;
  alreadyApplied: boolean;
  actorUserAccountId: string;
  changedAt: string;
}

export interface TenantLifecyclePreview {
  tenantId: string;
  legalName: string;
  currentStatus: TenantLifecycleStatus;
  targetStatus: TenantLifecycleStatus;
  transitionAllowed: boolean;
  alreadyAtTarget: boolean;
  counts: {
    activeLegalEntities: number;
    activeBusinesses: number;
    suspendedBusinesses: number;
    archivedBusinesses: number;
    activeMemberships: number;
    publishedStorefronts: number;
    publishedRecruitmentOpenings: number;
  };
  warnings: string[];
}

export interface TenantLifecycleTransitionResult {
  ok: true;
  id: string;
  status: TenantLifecycleStatus;
  previousStatus: TenantLifecycleStatus;
  alreadyApplied: boolean;
  actorUserAccountId: string;
  changedAt: string;
}

function sqlCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

export async function actorMayManageLifecycle(client: SessionQueryClient): Promise<boolean> {
  const row = (
    await client.query<{ allowed: boolean }>(
      "SELECT bomi.current_actor_may_manage_lifecycle() AS allowed",
    )
  ).rows[0];
  return row?.allowed === true;
}

export async function requireTenantRootLifecycleAuthority(
  client: SessionQueryClient,
): Promise<void> {
  if (!(await actorMayManageLifecycle(client))) {
    throw new ApiException(
      403,
      "permission_denied",
      "Only a tenant-root administrator may manage business or organisation lifecycle status.",
    );
  }
}

export async function previewBusinessLifecycle(
  client: SessionQueryClient,
  businessId: string,
  targetStatus: BusinessLifecycleStatus,
): Promise<BusinessLifecyclePreview> {
  await requireTenantRootLifecycleAuthority(client);

  let row:
    | {
        business_id: string;
        business_name: string;
        current_status: BusinessLifecycleStatus;
        active_businesses_total: number;
        active_users_with_grants: number;
        active_storefronts: number;
        published_storefronts: number;
        published_recruitment_openings: number;
        open_workflow_tasks: number;
      }
    | undefined;
  try {
    row = (
      await client.query<{
        business_id: string;
        business_name: string;
        current_status: BusinessLifecycleStatus;
        active_businesses_total: number;
        active_users_with_grants: number;
        active_storefronts: number;
        published_storefronts: number;
        published_recruitment_openings: number;
        open_workflow_tasks: number;
      }>("SELECT * FROM bomi.business_lifecycle_impact_counts($1::uuid)", [businessId])
    ).rows[0];
  } catch (error) {
    const code = sqlCode(error);
    if (code === "P0002") {
      throw new ApiException(404, "business_not_found", "Operating business was not found.");
    }
    if (code === "42501") {
      throw new ApiException(
        403,
        "permission_denied",
        "Only a tenant-root administrator may preview business lifecycle changes.",
      );
    }
    throw error;
  }

  if (!row) {
    throw new ApiException(404, "business_not_found", "Operating business was not found.");
  }

  const currentStatus = row.current_status;
  const alreadyAtTarget = currentStatus === targetStatus;
  const transitionAllowed = !(currentStatus === "archived" && targetStatus !== "archived");

  const activeBusinessesTotal = Number(row.active_businesses_total ?? 0);
  let activeBusinessesRemainingAfter = activeBusinessesTotal;
  if (transitionAllowed && !alreadyAtTarget) {
    if (currentStatus === "active" && targetStatus !== "active") {
      activeBusinessesRemainingAfter = Math.max(0, activeBusinessesTotal - 1);
    } else if (currentStatus !== "active" && targetStatus === "active") {
      activeBusinessesRemainingAfter = activeBusinessesTotal + 1;
    }
  }
  const willLeaveZeroActiveBusinesses =
    transitionAllowed &&
    !alreadyAtTarget &&
    currentStatus === "active" &&
    targetStatus !== "active" &&
    activeBusinessesRemainingAfter === 0;

  const warnings: string[] = [];
  if (!transitionAllowed) {
    warnings.push(
      "This operating business is archived. Archival is terminal and cannot be reactivated or suspended.",
    );
  } else if (alreadyAtTarget) {
    warnings.push(`This operating business is already ${currentStatus}.`);
  } else if (targetStatus === "suspended") {
    if (willLeaveZeroActiveBusinesses) {
      warnings.push(
        "This is the last active operating business in the organisation. Suspending it will leave zero active operating businesses remaining. The organisation itself will remain active and will not be automatically suspended.",
      );
    }
    warnings.push(
      "Operational access to this business will be paused immediately, and public storefronts, public recruitment listings, and background jobs for this business will become unavailable.",
    );
    warnings.push(
      "Non-destructive: storefront publication state, recruitment opening status, staff grants, and historical records are preserved and will be restored upon reactivation.",
    );
  } else if (targetStatus === "archived") {
    if (willLeaveZeroActiveBusinesses) {
      warnings.push(
        "This is the last active operating business in the organisation. Archiving it will leave zero active operating businesses remaining. The organisation itself will remain active and will not be automatically suspended.",
      );
    }
    warnings.push(
      "Archival is terminal and irreversible. Once archived, this operating business cannot be reactivated.",
    );
    warnings.push(
      "Operational access, public storefronts, public recruitment listings, and background jobs for this business will cease. Historical records, audit trails, and preserved configuration remain intact for compliance.",
    );
  } else if (targetStatus === "active") {
    warnings.push(
      "Reactivating this business restores operational access, background processing, and public storefront and recruitment availability according to their preserved publication states.",
    );
  }

  return {
    businessId: row.business_id,
    businessName: row.business_name,
    currentStatus,
    targetStatus,
    transitionAllowed,
    alreadyAtTarget,
    isTerminalTarget: targetStatus === "archived",
    counts: {
      activeBusinessesTotal,
      activeBusinessesRemainingAfter,
      activeUsersWithGrants: Number(row.active_users_with_grants ?? 0),
      activeStorefronts: Number(row.active_storefronts ?? 0),
      publishedStorefronts: Number(row.published_storefronts ?? 0),
      publishedRecruitmentOpenings: Number(row.published_recruitment_openings ?? 0),
      openWorkflowTasks: Number(row.open_workflow_tasks ?? 0),
    },
    willLeaveZeroActiveBusinesses,
    warnings,
  };
}

export async function updateBusinessLifecycleStatus(
  client: SessionQueryClient,
  businessId: string,
  input: { status: BusinessLifecycleStatus; reason?: string },
): Promise<BusinessLifecycleTransitionResult> {
  await requireTenantRootLifecycleAuthority(client);
  try {
    const res = await client.query<{
      business_id: string;
      status: BusinessLifecycleStatus;
      previous_status: BusinessLifecycleStatus;
      already_applied: boolean;
      actor_user_account_id: string;
      changed_at: string | Date;
    }>("SELECT * FROM bomi.transition_business_lifecycle_status($1::uuid, $2::text, $3::text)", [
      businessId,
      input.status,
      input.reason ?? null,
    ]);
    const row = res.rows[0];
    if (!row) {
      throw new ApiException(404, "business_not_found", "Operating business was not found.");
    }
    return {
      ok: true,
      id: row.business_id,
      status: row.status,
      previousStatus: row.previous_status,
      alreadyApplied: row.already_applied === true,
      actorUserAccountId: row.actor_user_account_id,
      changedAt:
        row.changed_at instanceof Date ? row.changed_at.toISOString() : String(row.changed_at),
    };
  } catch (error) {
    if (error instanceof ApiException) {
      throw error;
    }
    const code = sqlCode(error);
    if (code === "42501") {
      throw new ApiException(
        403,
        "permission_denied",
        "Only a tenant-root administrator in an active organisation may change business lifecycle status.",
      );
    }
    if (code === "P0002") {
      throw new ApiException(404, "business_not_found", "Operating business was not found.");
    }
    if (code === "23514") {
      throw new ApiException(
        409,
        "business_archived_terminal",
        "Archived operating businesses are terminal and cannot be reactivated or suspended.",
      );
    }
    if (code === "22023") {
      throw new ApiException(400, "validation_failed", "Invalid business lifecycle status.");
    }
    throw error;
  }
}

export async function previewTenantLifecycle(
  client: SessionQueryClient,
  targetStatus: TenantLifecycleStatus,
): Promise<TenantLifecyclePreview> {
  await requireTenantRootLifecycleAuthority(client);
  let row:
    | {
        tenant_id: string;
        legal_name: string;
        current_status: TenantLifecycleStatus;
        active_legal_entities: number;
        active_businesses: number;
        suspended_businesses: number;
        archived_businesses: number;
        active_memberships: number;
        published_storefronts: number;
        published_recruitment_openings: number;
      }
    | undefined;
  try {
    row = (
      await client.query<{
        tenant_id: string;
        legal_name: string;
        current_status: TenantLifecycleStatus;
        active_legal_entities: number;
        active_businesses: number;
        suspended_businesses: number;
        archived_businesses: number;
        active_memberships: number;
        published_storefronts: number;
        published_recruitment_openings: number;
      }>("SELECT * FROM bomi.tenant_lifecycle_impact_counts()")
    ).rows[0];
  } catch (error) {
    const code = sqlCode(error);
    if (code === "42501") {
      throw new ApiException(
        403,
        "permission_denied",
        "Only a tenant-root administrator may preview organisation lifecycle changes.",
      );
    }
    if (code === "P0002") {
      throw new ApiException(404, "tenant_not_found", "Organisation was not found.");
    }
    throw error;
  }

  if (!row) {
    throw new ApiException(404, "tenant_not_found", "Organisation was not found.");
  }

  const currentStatus = row.current_status;
  const alreadyAtTarget = currentStatus === targetStatus;
  const warnings: string[] = [];

  if (alreadyAtTarget) {
    warnings.push(`This organisation is already ${currentStatus}.`);
  } else if (targetStatus === "suspended") {
    warnings.push(
      "Suspending the organisation immediately blocks all ordinary API and workspace access for all members, pauses public storefronts and public recruitment across every business, and halts background worker jobs.",
    );
    warnings.push(
      "Non-destructive: business statuses, storefront publication states, recruitment opening statuses, member grants, and historical records are preserved.",
    );
    warnings.push(
      "Only an authenticated tenant-root administrator will be able to reactivate the organisation from the recovery screen.",
    );
  } else {
    warnings.push(
      "Reactivating the organisation restores workspace access, background jobs, and public availability for active businesses. Businesses that were individually suspended or archived remain in their own lifecycle state.",
    );
  }

  return {
    tenantId: row.tenant_id,
    legalName: row.legal_name,
    currentStatus,
    targetStatus,
    transitionAllowed: true,
    alreadyAtTarget,
    counts: {
      activeLegalEntities: Number(row.active_legal_entities ?? 0),
      activeBusinesses: Number(row.active_businesses ?? 0),
      suspendedBusinesses: Number(row.suspended_businesses ?? 0),
      archivedBusinesses: Number(row.archived_businesses ?? 0),
      activeMemberships: Number(row.active_memberships ?? 0),
      publishedStorefronts: Number(row.published_storefronts ?? 0),
      publishedRecruitmentOpenings: Number(row.published_recruitment_openings ?? 0),
    },
    warnings,
  };
}

export async function updateTenantLifecycleStatus(
  client: SessionQueryClient,
  input: { status: TenantLifecycleStatus; reason?: string },
): Promise<TenantLifecycleTransitionResult> {
  await requireTenantRootLifecycleAuthority(client);
  try {
    const res = await client.query<{
      tenant_id: string;
      status: TenantLifecycleStatus;
      previous_status: TenantLifecycleStatus;
      already_applied: boolean;
      actor_user_account_id: string;
      changed_at: string | Date;
    }>("SELECT * FROM bomi.transition_tenant_lifecycle_status($1::text, $2::text)", [
      input.status,
      input.reason ?? null,
    ]);
    const row = res.rows[0];
    if (!row) {
      throw new ApiException(404, "tenant_not_found", "Organisation was not found.");
    }
    return {
      ok: true,
      id: row.tenant_id,
      status: row.status,
      previousStatus: row.previous_status,
      alreadyApplied: row.already_applied === true,
      actorUserAccountId: row.actor_user_account_id,
      changedAt:
        row.changed_at instanceof Date ? row.changed_at.toISOString() : String(row.changed_at),
    };
  } catch (error) {
    if (error instanceof ApiException) {
      throw error;
    }
    const code = sqlCode(error);
    if (code === "42501") {
      throw new ApiException(
        403,
        "permission_denied",
        "Only a tenant-root administrator may change organisation lifecycle status.",
      );
    }
    if (code === "P0002") {
      throw new ApiException(404, "tenant_not_found", "Organisation was not found.");
    }
    if (code === "22023") {
      throw new ApiException(400, "validation_failed", "Invalid organisation lifecycle status.");
    }
    throw error;
  }
}
