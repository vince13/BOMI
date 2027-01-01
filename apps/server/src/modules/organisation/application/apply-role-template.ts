import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import type { PermissionGrantTable, PermissionScopeType } from "./require-permission";
import { grantTableForPermissionCode, resolveGrantScopeForCode } from "./permission-grant-table";
import { assertPermissionsEligibleAtScope } from "./module-eligibility";
import { getRoleTemplate } from "./role-templates";
import { requireAccessManageGrants } from "./require-permission";

export interface ApplyRoleTemplateInput {
  templateId: string;
  actorUserAccountId: string;
  scopeType: PermissionScopeType;
  scopeId: string | null;
  /** Required for workforce.* codes in tenant-scoped templates (workforce grants are node-scoped only). */
  anchorBusinessScopeId?: string | null;
}

export interface ApplyRoleTemplateResult {
  templateId: string;
  actorUserAccountId: string;
  inserted: number;
  skipped: number;
  permissionCodes: string[];
}

export async function insertIdempotentGrant(
  client: SessionQueryClient,
  table: PermissionGrantTable,
  actorId: string,
  code: string,
  scopeType: string,
  scopeId: string | null,
  ownerId: string,
): Promise<boolean> {
  const result = await client.query(
    `INSERT INTO ${table} (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT bomi.current_tenant_id(), $1::uuid, p.id, $2, $3::uuid, 'active', $4::uuid
       FROM permissions AS p
      WHERE p.code = $5
        AND NOT EXISTS (
          SELECT 1 FROM ${table} AS g
           WHERE g.tenant_id = bomi.current_tenant_id()
             AND g.actor_user_account_id = $1::uuid
             AND g.permission_id = p.id
             AND g.scope_type = $2
             AND g.scope_id IS NOT DISTINCT FROM $3::uuid
             AND g.status = 'active'
        )
     RETURNING id`,
    [actorId, scopeType, scopeId, ownerId, code],
  );
  return (result.rowCount ?? 0) > 0;
}

function assertRoleTemplateInput(
  template: NonNullable<ReturnType<typeof getRoleTemplate>>,
  input: ApplyRoleTemplateInput,
) {
  if (template.scopeKind === "tenant") {
    if (input.scopeType !== "tenant" || input.scopeId != null) {
      throw new ApiException(
        400,
        "role_template_scope",
        "This template must be applied at tenant-wide scope.",
      );
    }
  } else if (input.scopeType !== "business" || !input.scopeId) {
    throw new ApiException(
      400,
      "role_template_scope",
      "This template must be applied at a business node.",
    );
  }
}

export async function applyRoleTemplateGrants(
  client: SessionQueryClient,
  input: ApplyRoleTemplateInput,
  ownerUserAccountId: string,
): Promise<ApplyRoleTemplateResult> {
  const template = getRoleTemplate(input.templateId);
  if (!template) {
    throw new ApiException(400, "role_template_not_found", "Role template was not found.");
  }
  assertRoleTemplateInput(template, input);
  if (
    template.scopeKind === "tenant" &&
    template.permissionCodes.some((code) => code.startsWith("workforce.")) &&
    !input.anchorBusinessScopeId
  ) {
    throw new ApiException(
      400,
      "anchor_business_required",
      "Workforce permissions in this template need an anchor business.",
    );
  }

  if (template.scopeKind === "business" && input.scopeId) {
    const scopeOk = await client.query(
      `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), 'business', $1::uuid) AS ok`,
      [input.scopeId],
    );
    if (!scopeOk.rows[0]?.ok) {
      throw new ApiException(400, "scope_not_found", "Business scope was not found.");
    }
  }

  const businessScopeId = template.scopeKind === "business" ? input.scopeId : null;
  const dutyRows = await client.query<{ code: string; duty_scope: string }>(
    `SELECT code, duty_scope FROM permissions WHERE code = ANY($1::text[])`,
    [[...template.permissionCodes]],
  );
  const dutyScopeByCode = new Map(dutyRows.rows.map((row) => [row.code, row.duty_scope]));
  const codesByScope = new Map<
    string,
    { scopeType: PermissionScopeType; scopeId: string | null; codes: string[] }
  >();
  for (const code of template.permissionCodes) {
    const { scopeType, scopeId } = resolveGrantScopeForCode(
      code,
      template.scopeKind,
      businessScopeId,
      input.anchorBusinessScopeId ?? null,
    );
    const key = `${scopeType}:${scopeId ?? ""}`;
    const group = codesByScope.get(key) ?? { scopeType, scopeId, codes: [] };
    group.codes.push(code);
    codesByScope.set(key, group);
  }
  for (const group of codesByScope.values()) {
    await assertPermissionsEligibleAtScope(
      client,
      group.scopeType,
      group.scopeId,
      group.codes,
      dutyScopeByCode,
    );
  }
  let inserted = 0;
  let skipped = 0;

  for (const code of template.permissionCodes) {
    const table = grantTableForPermissionCode(code);
    const { scopeType, scopeId } = resolveGrantScopeForCode(
      code,
      template.scopeKind,
      businessScopeId,
      input.anchorBusinessScopeId ?? null,
    );
    let created = false;
    try {
      created = await insertIdempotentGrant(
        client,
        table,
        input.actorUserAccountId,
        code,
        scopeType,
        scopeId,
        ownerUserAccountId,
      );
    } catch (error) {
      const pgCode =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : "unknown";
      const message = error instanceof Error ? error.message : "grant insert failed";
      throw new ApiException(
        400,
        "role_template_grant_failed",
        `${input.templateId}/${code}: ${message} (${pgCode})`,
      );
    }
    if (created) inserted += 1;
    else skipped += 1;
  }

  return {
    templateId: template.id,
    actorUserAccountId: input.actorUserAccountId,
    inserted,
    skipped,
    permissionCodes: [...template.permissionCodes],
  };
}

export async function applyRoleTemplate(
  client: SessionQueryClient,
  input: ApplyRoleTemplateInput,
): Promise<ApplyRoleTemplateResult> {
  const template = getRoleTemplate(input.templateId);
  if (!template) {
    throw new ApiException(400, "role_template_not_found", "Role template was not found.");
  }
  assertRoleTemplateInput(template, input);

  const member = await client.query(
    `SELECT bomi.account_is_active_member(bomi.current_tenant_id(), $1::uuid) AS ok`,
    [input.actorUserAccountId],
  );
  if (member.rows[0]?.ok !== true) {
    throw new ApiException(
      400,
      "directory_user_not_found",
      "User is not an active member of this tenant.",
    );
  }

  const actorRes = await client.query<{ actor: string }>(
    `SELECT bomi.current_user_account_id()::text AS actor`,
  );
  const ownerId = actorRes.rows[0]?.actor;
  if (!ownerId) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (input.actorUserAccountId === ownerId) {
    throw new ApiException(
      400,
      "grant_self_refused",
      "Grants cannot be applied to your own account.",
    );
  }

  if (template.scopeKind === "business" && input.scopeId) {
    const scopeOk = await client.query(
      `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), 'business', $1::uuid) AS ok`,
      [input.scopeId],
    );
    if (!scopeOk.rows[0]?.ok) {
      throw new ApiException(400, "scope_not_found", "Business scope was not found.");
    }
  }

  await requireAccessManageGrants(client, input.scopeType, input.scopeId);

  const businessScopeId = template.scopeKind === "business" ? input.scopeId : null;
  for (const code of template.permissionCodes) {
    grantTableForPermissionCode(code);
    const { scopeType, scopeId } = resolveGrantScopeForCode(
      code,
      template.scopeKind,
      businessScopeId,
      input.anchorBusinessScopeId ?? null,
    );
    await requireAccessManageGrants(client, scopeType, scopeId);
  }

  return applyRoleTemplateGrants(client, input, ownerId);
}
