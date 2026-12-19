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
  await client.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, $4::jsonb)`, [
    input.action,
    input.objectType,
    input.objectId,
    JSON.stringify(payload),
  ]);
}