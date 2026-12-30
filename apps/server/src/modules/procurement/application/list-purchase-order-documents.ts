import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { OperationalListQuery } from "../../../api/operational-list-query";
import { scopeSql } from "../../../api/operational-list-query";

export async function listProcurementPurchaseOrderDocuments(
  client: SessionQueryClient,
  query: OperationalListQuery,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>[]> {
  const params: unknown[] = [];
  const scope = scopeSql(query, params, "po.scope_type", "po.scope_id", operatingBusinessId);
  let search = "";
  if (query.q?.trim()) {
    const pattern = `%${query.q.trim().replace(/[%_\\]/g, "\\$&")}%`;
    params.push(pattern);
    const idx = params.length;
    search = ` AND (po.document_number ILIKE $${idx} ESCAPE '\\' OR supplier.name ILIKE $${idx} ESCAPE '\\')`;
  }
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query(
    `SELECT po.id,
            po.document_number,
            po.order_date,
            po.total::text AS total,
            po.currency,
            po.scope_type,
            po.scope_id,
            po.source_form_instance_id,
            po.created_at,
            supplier.name AS supplier_name,
            COUNT(DISTINCT line.id)::int AS line_count,
            CASE
              WHEN COUNT(DISTINCT line.id) = 0 THEN 'open'
              WHEN COUNT(DISTINCT line.id) = COUNT(DISTINCT receipt.id) THEN 'fully_received'
              ELSE 'partially_received'
            END AS fulfillment_status
       FROM procurement_purchase_orders po
       INNER JOIN procurement_suppliers supplier
         ON supplier.tenant_id = po.tenant_id AND supplier.id = po.supplier_id
       LEFT JOIN procurement_purchase_order_lines line
         ON line.tenant_id = po.tenant_id AND line.purchase_order_id = po.id
       LEFT JOIN procurement_orders fulfilment
         ON fulfilment.tenant_id = po.tenant_id AND fulfilment.id = line.fulfillment_order_id
       LEFT JOIN procurement_receipts receipt
         ON receipt.tenant_id = po.tenant_id AND receipt.order_id = fulfilment.id
      WHERE po.tenant_id = bomi.current_tenant_id()${scope}${search}
      GROUP BY po.id, supplier.name
      ORDER BY po.created_at DESC, po.id
      LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows;
}

export async function listProcurementPurchaseOrderDocumentLines(
  client: SessionQueryClient,
  query: OperationalListQuery,
  purchaseOrderId?: string,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>[]> {
  const params: unknown[] = [];
  let poFilter = "";
  if (purchaseOrderId) {
    params.push(purchaseOrderId);
    poFilter = ` AND po.id = $${params.length}::uuid`;
  }
  const scope = scopeSql(query, params, "po.scope_type", "po.scope_id", operatingBusinessId);
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query(
    `SELECT line.id,
            line.line_number,
            line.description,
            line.quantity::text AS quantity,
            line.unit,
            line.unit_cost::text AS unit_cost,
            line.line_total::text AS line_total,
            item.name AS item_name,
            line.fulfillment_order_id,
            po.id AS purchase_order_id,
            po.document_number,
            po.source_form_instance_id,
            CASE WHEN receipt.id IS NOT NULL THEN 'received' ELSE 'awaiting_receipt' END AS fulfillment_status
       FROM procurement_purchase_order_lines line
       INNER JOIN procurement_purchase_orders po
         ON po.tenant_id = line.tenant_id AND po.id = line.purchase_order_id
       LEFT JOIN inventory_items item
         ON item.tenant_id = line.tenant_id AND item.id = line.item_id
       LEFT JOIN procurement_receipts receipt
         ON receipt.tenant_id = line.tenant_id AND receipt.order_id = line.fulfillment_order_id
      WHERE line.tenant_id = bomi.current_tenant_id()${poFilter}${scope}
      ORDER BY line.line_number
      LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows;
}