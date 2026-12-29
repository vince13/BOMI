import type { SessionQueryClient } from "../../../../infrastructure/database/authorised-session";

export type DocumentLinkEntityType =
  | "procurement_purchase_order"
  | "procurement_order"
  | "procurement_receipt"
  | "finance_invoice"
  | "finance_payment"
  | "finance_journal"
  | "other";

export async function insertDocumentLink(
  client: SessionQueryClient,
  input: {
    instanceId: string;
    entityType: DocumentLinkEntityType;
    entityId: string;
    relation?: "source" | "supports" | "created_from" | "settles";
  },
): Promise<void> {
  await client.query(
    `INSERT INTO document_links (tenant_id, instance_id, entity_type, entity_id, relation, created_by)
     SELECT bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4, bomi.current_user_account_id()
     ON CONFLICT (tenant_id, instance_id, entity_type, entity_id) DO NOTHING`,
    [input.instanceId, input.entityType, input.entityId, input.relation ?? "source"],
  );
}

export async function listDocumentLinksForForm(
  client: SessionQueryClient,
  instanceId: string,
): Promise<
  Array<{ entity_type: string; entity_id: string; relation: string; created_at: string }>
> {
  const r = await client.query<{
    entity_type: string;
    entity_id: string;
    relation: string;
    created_at: string;
  }>(
    `SELECT entity_type, entity_id, relation, created_at
       FROM document_links
      WHERE tenant_id = bomi.current_tenant_id() AND instance_id = $1::uuid
      ORDER BY created_at ASC`,
    [instanceId],
  );
  return r.rows;
}

export async function findLinkedEntityId(
  client: SessionQueryClient,
  instanceId: string,
  entityType: DocumentLinkEntityType,
): Promise<string | null> {
  const r = await client.query<{ entity_id: string }>(
    `SELECT entity_id FROM document_links
      WHERE tenant_id = bomi.current_tenant_id()
        AND instance_id = $1::uuid
        AND entity_type = $2
      LIMIT 1`,
    [instanceId, entityType],
  );
  return r.rows[0]?.entity_id ?? null;
}