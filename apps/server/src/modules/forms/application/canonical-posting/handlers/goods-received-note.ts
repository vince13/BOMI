import { ApiException } from "../../../../../api/api-exception";
import type { SessionQueryClient } from "../../../../../infrastructure/database/authorised-session";
import { recordGoodsReceipt } from "../../../../procurement/application/record-supply";
import { requirePermission } from "../../../../organisation/application/require-permission";
import type { FormRow } from "../../forms";
import { insertDocumentLink } from "../document-links";
import { resolveOperationalScope } from "../resolve-operational-scope";

export async function postGoodsReceivedNoteForm(
  client: SessionQueryClient,
  form: FormRow,
): Promise<{ receiptIds: string[] }> {
  const { scopeType, scopeId } = resolveOperationalScope(form);
  await requirePermission(client, {
    table: "procurement_permission_grants",
    permissionCode: "procurement.receive",
    scopeType,
    scopeId,
  });

  const data =
    typeof form.data === "object" && form.data !== null ? (form.data as Record<string, unknown>) : {};
  const purchaseOrderId =
    typeof data.purchaseOrderId === "string"
      ? data.purchaseOrderId.trim()
      : typeof data.poId === "string"
        ? data.poId.trim()
        : "";
  const locationId = typeof data.locationId === "string" ? data.locationId.trim() : "";
  if (!purchaseOrderId) {
    throw new ApiException(
      400,
      "form_posting_validation",
      "Goods received note requires purchaseOrderId linking to a posted purchase order.",
    );
  }
  if (!locationId) {
    throw new ApiException(
      400,
      "form_posting_validation",
      "Goods received note requires a stock location (locationId).",
    );
  }

  const poHeader = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT scope_type, scope_id::text AS scope_id
       FROM procurement_purchase_orders
      WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [purchaseOrderId],
  );
  const header = poHeader.rows[0];
  if (!header) {
    throw new ApiException(400, "form_posting_validation", "Purchase order was not found.");
  }
  if (header.scope_type !== scopeType || header.scope_id !== scopeId) {
    throw new ApiException(
      403,
      "scope_denied",
      "Purchase order is outside this form's operational scope.",
    );
  }

  const orders = await client.query<{ fulfillment_order_id: string }>(
    `SELECT fulfillment_order_id
       FROM procurement_purchase_order_lines
      WHERE tenant_id = bomi.current_tenant_id()
        AND purchase_order_id = $1::uuid
        AND fulfillment_order_id IS NOT NULL
      ORDER BY line_number`,
    [purchaseOrderId],
  );
  if (orders.rows.length === 0) {
    throw new ApiException(
      400,
      "form_posting_validation",
      "Purchase order has no fulfilment orders to receive.",
    );
  }

  const receiptIds: string[] = [];
  for (const row of orders.rows) {
    const orderId = row.fulfillment_order_id;
    const existingReceipt = await client.query<{ id: string }>(
      `SELECT id FROM procurement_receipts
        WHERE tenant_id = bomi.current_tenant_id() AND order_id = $1::uuid`,
      [orderId],
    );
    if (existingReceipt.rows[0]?.id) {
      receiptIds.push(existingReceipt.rows[0].id);
      continue;
    }
    const result = await recordGoodsReceipt(client, { orderId, locationId });
    if (!result.ok) {
      if (result.reason === "supply_access_not_granted") {
        throw new ApiException(403, "permission_denied", "Goods receipt permission denied.");
      }
      throw new ApiException(409, "form_posting_failed", "Stock on hand cannot go negative for this receipt.");
    }
    receiptIds.push(result.id);
    await insertDocumentLink(client, {
      instanceId: form.id,
      entityType: "procurement_receipt",
      entityId: result.id,
      relation: "supports",
    });
  }

  await insertDocumentLink(client, {
    instanceId: form.id,
    entityType: "procurement_purchase_order",
    entityId: purchaseOrderId,
    relation: "created_from",
  });

  return { receiptIds };
}