import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface OperatingContextRow {
  tenantId: string;
  tenantLegalName: string;
  businessId: string;
  businessName: string;
  arrangement: "model_a" | "model_b";
  isBusinessOwner: boolean;
}

export async function listAuthorisedOperatingContexts(
  client: SessionQueryClient,
  userAccountId: string,
): Promise<OperatingContextRow[]> {
  const result = await client.query<{
    tenant_id: string;
    tenant_legal_name: string;
    business_id: string;
    business_name: string;
    arrangement: string;
    is_business_owner: boolean;
  }>(
    `SELECT tenant_id, tenant_legal_name, business_id, business_name, arrangement, is_business_owner
       FROM bomi.authorised_operating_contexts($1::uuid)`,
    [userAccountId],
  );
  return result.rows.map((row) => ({
    tenantId: row.tenant_id,
    tenantLegalName: row.tenant_legal_name,
    businessId: row.business_id,
    businessName: row.business_name,
    arrangement: row.arrangement === "model_a" ? "model_a" : "model_b",
    isBusinessOwner: row.is_business_owner,
  }));
}

export async function actorMayOperateBusiness(
  client: SessionQueryClient,
  businessId: string,
): Promise<boolean> {
  const result = await client.query<{ ok: boolean }>(
    `SELECT bomi.actor_may_operate_business($1::uuid) AS ok`,
    [businessId],
  );
  return result.rows[0]?.ok === true;
}