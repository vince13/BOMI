import type { OrganisationNodeType } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface EmploymentRecordRequest {
  workforceMemberId: string;
  status: "active" | "suspended" | "ended";
  scopeType: OrganisationNodeType;
  scopeId: string;
  evidenceObjectId?: string | null;
  roleTemplateId?: string | null;
}

/**
 * Records one employment. The database checks the session actor's workforce grant.
 * This argument has no actor id. The evidence id points at an IMPL-006 original.
 */
export async function recordEmployment(
  client: SessionQueryClient,
  request: EmploymentRecordRequest,
): Promise<{ ok: true; id: string } | { ok: false; reason: "workforce_access_not_granted" }> {
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO employments (tenant_id, workforce_member_id, status, scope_type, scope_id, evidence_object_id, role_template_id)
       SELECT bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, $5::uuid, $6
       RETURNING id`,
      [
        request.workforceMemberId,
        request.status,
        request.scopeType,
        request.scopeId,
        request.evidenceObjectId ?? null,
        request.roleTemplateId ?? null,
      ],
    );
    return { ok: true, id: inserted.rows[0]?.id ?? "" };
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
    if (code === "42501" || code === "23514") {
      return { ok: false, reason: "workforce_access_not_granted" };
    }
    throw error;
  }
}
