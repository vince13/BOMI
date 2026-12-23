import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { getOnboardingSession } from "./onboarding";

export type EligibleOnboardingReviewerRow = {
  user_account_id: string;
  legal_name: string | null;
  grant_scope: "exact" | "tenant";
};

export async function listEligibleOnboardingReviewerAccounts(
  client: SessionQueryClient,
  sessionId: string,
): Promise<EligibleOnboardingReviewerRow[]> {
  await getOnboardingSession(client, sessionId);
  const session = await client.query<{ scope_type: string; scope_id: string | null }>(
    `SELECT scope_type, scope_id FROM onboarding_sessions WHERE id = $1::uuid`,
    [sessionId],
  );
  const scopeType = session.rows[0]?.scope_type;
  const scopeId = session.rows[0]?.scope_id ?? null;
  if (!scopeType) throw new ApiException(403, "permission_denied", "Permission is not granted.");

  const scopeIdParam = scopeType === "tenant" ? null : scopeId;
  const result = await client.query<EligibleOnboardingReviewerRow>(
    `SELECT DISTINCT ON (ua.id)
            ua.id::text AS user_account_id,
            NULLIF(btrim(wm.legal_name), '') AS legal_name,
            CASE
              WHEN access_grant.scope_type = 'tenant' THEN 'tenant'
              ELSE 'exact'
            END AS grant_scope
       FROM workflow_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       JOIN user_accounts AS ua ON ua.id = access_grant.actor_user_account_id
       JOIN tenant_memberships AS tm
         ON tm.user_account_id = ua.id
        AND tm.tenant_id = bomi.current_tenant_id()
        AND tm.status = 'active'
       LEFT JOIN LATERAL (
         SELECT legal_name
           FROM workforce_members AS member
          WHERE member.tenant_id = bomi.current_tenant_id()
            AND member.user_account_id = ua.id
            AND member.status = 'active'
          ORDER BY member.created_at
          LIMIT 1
       ) AS wm ON true
      WHERE access_grant.tenant_id = bomi.current_tenant_id()
        AND access_grant.status = 'active'
        AND ua.status = 'active'
        AND permission.code = 'workflow.approve'
        AND (
          (access_grant.scope_type = $1 AND access_grant.scope_id IS NOT DISTINCT FROM $2::uuid)
          OR (
            $1 <> 'tenant'
            AND access_grant.scope_type = 'tenant'
            AND access_grant.scope_id IS NULL
          )
        )
      ORDER BY ua.id, CASE WHEN access_grant.scope_type = 'tenant' THEN 1 ELSE 0 END`,
    [scopeType, scopeIdParam],
  );
  return result.rows;
}

export async function buildEligibleOnboardingReviewers(
  client: SessionQueryClient,
  sessionId: string,
  directoryByAccountId: ReadonlyMap<
    string,
    { email: string | null; name: string | null }
  >,
): Promise<
  Array<{
    userAccountId: string;
    displayLabel: string;
    email: string | null;
    grantScope: "exact" | "tenant";
    canRecordDecision: boolean;
    exclusionReason: string | null;
  }>
> {
  const sessionRow = await getOnboardingSession(client, sessionId);
  const ownerId = String(sessionRow.owner_user_account_id ?? "");
  const submitters = await client.query<{ submitted_by: string }>(
    `SELECT DISTINCT submitted_by::text
       FROM onboarding_revisions
      WHERE session_id = $1::uuid
        AND kind = 'submitted'
        AND tenant_id = bomi.current_tenant_id()`,
    [sessionId],
  );
  const submitterIds = new Set(submitters.rows.map((row) => row.submitted_by).filter(Boolean));

  const accounts = await listEligibleOnboardingReviewerAccounts(client, sessionId);
  const mapped = accounts.map((row) => {
    const auth = directoryByAccountId.get(row.user_account_id);
    const email = auth?.email ?? null;
    const displayLabel =
      row.legal_name?.trim() || auth?.name?.trim() || email || "Reviewer";
    let exclusionReason: string | null = null;
    if (row.user_account_id === ownerId) {
      exclusionReason = "Session owner cannot approve (separation of duties).";
    } else if (submitterIds.has(row.user_account_id)) {
      exclusionReason = "Submitter cannot approve their own revision.";
    }
    return {
      userAccountId: row.user_account_id,
      displayLabel,
      email,
      grantScope: row.grant_scope,
      canRecordDecision: exclusionReason == null,
      exclusionReason,
    };
  });
  return mapped.sort((a, b) => {
    if (a.canRecordDecision !== b.canRecordDecision) return a.canRecordDecision ? -1 : 1;
    return a.displayLabel.localeCompare(b.displayLabel);
  });
}