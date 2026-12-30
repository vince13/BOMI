import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { OperationalListQuery } from "../../../api/operational-list-query";
import { scopeSql } from "../../../api/operational-list-query";

export async function listPurchaseOrderStatus(
  client: SessionQueryClient,
  query: OperationalListQuery,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>[]> {
  const params: unknown[] = [];
  const scope = scopeSql(
    query,
    params,
    "purchase_order.scope_type",
    "purchase_order.scope_id",
    operatingBusinessId,
  );
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query(
    `SELECT purchase_order.id,
            purchase_order.quantity::text AS quantity,
            purchase_order.created_at,
            purchase_order.scope_type,
            purchase_order.scope_id,
            stock_item.name AS item_name,
            supplier.name AS supplier_name,
            receipt.id AS receipt_id,
            CASE
              WHEN receipt.id IS NOT NULL THEN 'received'
              ELSE 'awaiting_receipt'
            END AS fulfillment_status
       FROM procurement_orders purchase_order
       INNER JOIN inventory_items stock_item
         ON stock_item.tenant_id = purchase_order.tenant_id
        AND stock_item.id = purchase_order.item_id
       INNER JOIN procurement_suppliers supplier
         ON supplier.tenant_id = purchase_order.tenant_id
        AND supplier.id = purchase_order.supplier_id
       LEFT JOIN procurement_receipts receipt
         ON receipt.tenant_id = purchase_order.tenant_id
        AND receipt.order_id = purchase_order.id
      WHERE purchase_order.tenant_id = bomi.current_tenant_id()${scope}
      ORDER BY purchase_order.created_at DESC, purchase_order.id
      LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows;
}

export async function listInventoryCountVariances(
  client: SessionQueryClient,
  query: OperationalListQuery,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>[]> {
  const params: unknown[] = [];
  const scope = scopeSql(
    query,
    params,
    "stock_count.scope_type",
    "stock_count.scope_id",
    operatingBusinessId,
  );
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query(
    `SELECT stock_count.id,
            stock_count.counted_quantity::text AS counted_quantity,
            stock_count.on_hand_quantity::text AS on_hand_quantity,
            (stock_count.counted_quantity - stock_count.on_hand_quantity)::text AS variance_quantity,
            stock_count.reason,
            stock_count.created_at,
            stock_item.name AS item_name,
            stock_location.name AS location_name
       FROM inventory_counts stock_count
       INNER JOIN inventory_items stock_item
         ON stock_item.tenant_id = stock_count.tenant_id
        AND stock_item.id = stock_count.item_id
       INNER JOIN inventory_locations stock_location
         ON stock_location.tenant_id = stock_count.tenant_id
        AND stock_location.id = stock_count.location_id
      WHERE stock_count.tenant_id = bomi.current_tenant_id()
        AND stock_count.counted_quantity IS DISTINCT FROM stock_count.on_hand_quantity${scope}
      ORDER BY stock_count.created_at DESC, stock_count.id
      LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows;
}

export async function listInventoryItemInsights(
  client: SessionQueryClient,
  query: OperationalListQuery,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>[]> {
  const params: unknown[] = [];
  const scope = scopeSql(
    query,
    params,
    "item.scope_type",
    "item.scope_id",
    operatingBusinessId,
  );
  const limitIndex = params.length + 1;
  params.push(query.limit, query.offset);
  const result = await client.query(
    `WITH scoped_items AS (
       SELECT item.id, item.name, item.sku, item.scope_type, item.scope_id
         FROM inventory_items item
        WHERE item.tenant_id = bomi.current_tenant_id()
          AND item.archived_at IS NULL${scope}
     ),
     on_hand AS (
       SELECT movement.item_id,
              COALESCE(SUM(CASE WHEN movement.destination_location_id IS NOT NULL THEN movement.quantity ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN movement.source_location_id IS NOT NULL THEN movement.quantity ELSE 0 END), 0) AS total_on_hand
         FROM inventory_movements movement
        INNER JOIN scoped_items item ON item.id = movement.item_id
        WHERE movement.tenant_id = bomi.current_tenant_id()
        GROUP BY movement.item_id
     ),
     usage AS (
       SELECT movement.item_id,
              COALESCE(SUM(CASE WHEN movement.movement_kind = 'issue'
                   AND movement.created_at >= (now() - interval '30 days')
                  THEN movement.quantity ELSE 0 END), 0) AS issued_30d,
              COALESCE(SUM(CASE WHEN movement.movement_kind IN ('receipt', 'adjustment')
                   AND movement.destination_location_id IS NOT NULL
                   AND movement.created_at >= (now() - interval '30 days')
                  THEN movement.quantity ELSE 0 END), 0) AS inbound_30d
         FROM inventory_movements movement
        INNER JOIN scoped_items item ON item.id = movement.item_id
        WHERE movement.tenant_id = bomi.current_tenant_id()
        GROUP BY movement.item_id
     )
     SELECT item.id::text AS item_id,
            item.name AS item_name,
            item.sku,
            item.scope_type,
            item.scope_id::text AS scope_id,
            COALESCE(on_hand.total_on_hand, 0)::text AS total_on_hand,
            COALESCE(usage.issued_30d, 0)::text AS issued_last_30d,
            COALESCE(usage.inbound_30d, 0)::text AS inbound_last_30d
       FROM scoped_items item
       LEFT JOIN on_hand ON on_hand.item_id = item.id
       LEFT JOIN usage ON usage.item_id = item.id
      ORDER BY item.name, item.id
      LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
    params,
  );
  return result.rows;
}

export async function inventoryOperationalSummary(
  client: SessionQueryClient,
  query: OperationalListQuery,
  operatingBusinessId?: string | null,
): Promise<Record<string, unknown>> {
  const params: unknown[] = [];
  const scope = scopeSql(
    query,
    params,
    "item.scope_type",
    "item.scope_id",
    operatingBusinessId,
  );
  const summary = await client.query<{
    stock_item_count: string;
    location_count: string;
    movement_count: string;
    open_order_count: string;
    variance_count: string;
    zero_stock_rows: string;
  }>(
     `WITH scoped_items AS (
       SELECT item.id, item.scope_type, item.scope_id
         FROM inventory_items item
        WHERE item.tenant_id = bomi.current_tenant_id()
          AND item.archived_at IS NULL${scope}
     ),
     levels AS (
       SELECT item.id AS item_id,
              location.id AS location_id,
              COALESCE(SUM(CASE WHEN movement.destination_location_id = location.id THEN movement.quantity ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN movement.source_location_id = location.id THEN movement.quantity ELSE 0 END), 0) AS on_hand
         FROM scoped_items item
         JOIN inventory_locations location
           ON location.tenant_id = bomi.current_tenant_id()
          AND location.scope_type = item.scope_type
          AND location.scope_id = item.scope_id
         LEFT JOIN inventory_movements movement
           ON movement.tenant_id = bomi.current_tenant_id()
          AND movement.item_id = item.id
          AND (movement.source_location_id = location.id OR movement.destination_location_id = location.id)
        GROUP BY item.id, location.id
     )
     SELECT
       (SELECT COUNT(*)::text FROM scoped_items) AS stock_item_count,
       (SELECT COUNT(*)::text FROM inventory_locations loc
         WHERE loc.tenant_id = bomi.current_tenant_id()
           AND loc.archived_at IS NULL
           AND EXISTS (
             SELECT 1 FROM scoped_items si
              WHERE si.scope_type = loc.scope_type AND si.scope_id = loc.scope_id
           )) AS location_count,
       (SELECT COUNT(*)::text FROM inventory_movements mov
         INNER JOIN scoped_items si ON si.id = mov.item_id
        WHERE mov.tenant_id = bomi.current_tenant_id()) AS movement_count,
       (SELECT COUNT(*)::text FROM procurement_orders ord
         LEFT JOIN procurement_receipts rec
           ON rec.tenant_id = ord.tenant_id AND rec.order_id = ord.id
        WHERE ord.tenant_id = bomi.current_tenant_id()
          AND rec.id IS NULL
          AND EXISTS (
            SELECT 1 FROM scoped_items si
             WHERE si.scope_type = ord.scope_type AND si.scope_id = ord.scope_id
          )) AS open_order_count,
       (SELECT COUNT(*)::text FROM inventory_counts cnt
         INNER JOIN scoped_items si ON si.id = cnt.item_id
        WHERE cnt.tenant_id = bomi.current_tenant_id()
          AND cnt.counted_quantity IS DISTINCT FROM cnt.on_hand_quantity) AS variance_count,
       (SELECT COUNT(*)::text FROM levels WHERE on_hand <= 0) AS zero_stock_rows`,
    params,
  );
  const row = summary.rows[0];
  return {
    stockItemCount: row?.stock_item_count ?? "0",
    locationCount: row?.location_count ?? "0",
    movementCount: row?.movement_count ?? "0",
    openPurchaseOrderCount: row?.open_order_count ?? "0",
    countVarianceRows: row?.variance_count ?? "0",
    zeroOrNegativeStockRows: row?.zero_stock_rows ?? "0",
    reorderThresholdSupported: false,
    reorderThresholdNote:
      "No reorder_threshold column exists on inventory_items in IMPL-008. Threshold alerts require a future migration proposal.",
  };
}