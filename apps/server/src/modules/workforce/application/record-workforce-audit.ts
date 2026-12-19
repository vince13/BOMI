import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export async function recordWorkforceAudit(
  client: SessionQueryClient,
  input: {
    action: string;
    objectType: string;
    objectId: string;
    scopeType?: string;
    scopeId?: string | null;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  const payload: Record<string, unknown> = { ...(input.payload ?? {}) };
  if (input.scopeType) {
    payload.scopeType = input.scopeType;
    payload.scopeId = input.scopeId ?? null;
  }
  await client.query(
    `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
     VALUES (
       bomi.current_tenant_id(),
       bomi.current_user_account_id(),
       $1,
       $2,
       $3::uuid,
       $4::jsonb
     )`,
    [input.action, input.objectType, input.objectId, JSON.stringify(payload)],
  );
}