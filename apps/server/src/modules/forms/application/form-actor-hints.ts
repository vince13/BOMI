import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { FormRow } from "./forms";

async function sharedInstanceIdsForActor(
  client: SessionQueryClient,
  instanceIds: string[],
): Promise<Set<string>> {
  if (instanceIds.length === 0) return new Set();
  const actor = await client.query<{ id: string | null }>(
    `SELECT bomi.current_user_account_id()::text AS id`,
  );
  const actorId = actor.rows[0]?.id;
  if (!actorId) return new Set();
  const shared = await client.query<{ instance_id: string }>(
    `SELECT instance_id::text
       FROM form_instance_members
      WHERE tenant_id = bomi.current_tenant_id()
        AND user_account_id = $1::uuid
        AND instance_id = ANY($2::uuid[])`,
    [actorId, instanceIds],
  );
  return new Set(shared.rows.map((row) => row.instance_id));
}

export async function attachFormActorHints<T extends FormRow | FormRow[]>(
  client: SessionQueryClient,
  payload: T,
): Promise<T> {
  const rows = Array.isArray(payload) ? payload : [payload];
  const sharedIds = await sharedInstanceIdsForActor(
    client,
    rows.map((row) => row.id),
  );
  for (const row of rows) {
    row.shared_with_actor = sharedIds.has(row.id);
  }
  return payload;
}