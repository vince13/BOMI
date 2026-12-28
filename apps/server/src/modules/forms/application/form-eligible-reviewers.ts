import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { getForm } from "./forms";

export type EligibleFormReviewerRow = {
  user_account_id: string;
  legal_name: string | null;
  grant_scope: "exact" | "tenant";
};

export async function listEligibleFormReviewerAccounts(
  client: SessionQueryClient,
  formId: string,
): Promise<EligibleFormReviewerRow[]> {
  const form = await getForm(client, formId);
  const scopeType = form.scope_type;
  const scopeId = form.scope_id ?? null;
  const scopeIdParam = scopeType === "tenant" ? null : scopeId;

  const result = await client.query<EligibleFormReviewerRow>(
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

export async function buildEligibleFormReviewers(
  client: SessionQueryClient,
  formId: string,
  directoryByAccountId: ReadonlyMap<string, { email: string | null; name: string | null }>,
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
  const form = await getForm(client, formId);
  const creatorId = form.created_by ? String(form.created_by) : "";
  const submitterId = form.submitted_by ? String(form.submitted_by) : "";

  const accounts = await listEligibleFormReviewerAccounts(client, formId);
  const mapped = accounts.map((row) => {
    const auth = directoryByAccountId.get(row.user_account_id);
    const email = auth?.email ?? null;
    const displayLabel =
      row.legal_name?.trim() || auth?.name?.trim() || email || "Approver";
    let exclusionReason: string | null = null;
    if (row.user_account_id === creatorId) {
      exclusionReason = "Creator cannot approve their own form.";
    } else if (submitterId && row.user_account_id === submitterId) {
      exclusionReason = "Submitter cannot approve their own submission.";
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