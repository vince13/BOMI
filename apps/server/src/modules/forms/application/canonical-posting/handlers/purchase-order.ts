import { ApiException } from "../../../../../api/api-exception";
import type { SessionQueryClient } from "../../../../../infrastructure/database/authorised-session";
import { requirePermission } from "../../../../organisation/application/require-permission";
import type { FormRow } from "../../forms";
import { insertDocumentLink } from "../document-links";
import { resolveOperationalScope } from "../resolve-operational-scope";

type PoLine = {
  itemId: string;
  description: string;
  qty: number;
  unit: string;
  unitCost: number | null;
  lineTotal: number | null;
};

function parsePurchaseOrderData(form: FormRow): {
  supplierId: string;
  documentNumber: string;
  orderDate: string | null;
  requiredDate: string | null;
  deliveryLocation: string;
  paymentTerms: string;
  currency: string;
  lines: PoLine[];
} {
  const data =
    typeof form.data === "object" && form.data !== null ? (form.data as Record<string, unknown>) : {};
  const supplierId = typeof data.supplierId === "string" ? data.supplierId.trim() : "";
  if (!supplierId) {
    throw new ApiException(
      400,
      "form_posting_validation",
      "Purchase order posting requires a selected supplier (supplierId).",
    );
  }
  const rawItems = data.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new ApiException(400, "form_posting_validation", "Purchase order has no line items.");
  }
  const lines: PoLine[] = [];
  rawItems.forEach((raw, index) => {
    const row = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
    const itemId = typeof row.itemId === "string" ? row.itemId.trim() : "";
    if (!itemId) {
      throw new ApiException(
        400,
        "form_posting_validation",
        `Line ${index + 1} must reference an inventory item (itemId). Free-text lines cannot be posted.`,
      );
    }
    const description = typeof row.description === "string" ? row.description.trim() : "";
    if (!description) {
      throw new ApiException(400, "form_posting_validation", `Line ${index + 1} requires a description.`);
    }
    const qty = Number(row.qty);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new ApiException(400, "form_posting_validation", `Line ${index + 1} requires quantity above zero.`);
    }
    const unit = typeof row.unit === "string" ? row.unit : "";
    const unitCost = row.unitCost === undefined || row.unitCost === "" ? null : Number(row.unitCost);
    const lineTotal = row.lineTotal === undefined || row.lineTotal === "" ? null : Number(row.lineTotal);
    lines.push({
      itemId,
      description,
      qty,
      unit,
      unitCost: unitCost !== null && Number.isFinite(unitCost) ? unitCost : null,
      lineTotal: lineTotal !== null && Number.isFinite(lineTotal) ? lineTotal : null,
    });
  });
  return {
    supplierId,
    documentNumber:
      typeof data.documentNumber === "string"
        ? data.documentNumber
        : typeof data.poNumber === "string"
          ? data.poNumber
          : "",
    orderDate: typeof data.orderDate === "string" ? data.orderDate : null,
    requiredDate: typeof data.requiredDate === "string" ? data.requiredDate : null,
    deliveryLocation: typeof data.deliveryLocation === "string" ? data.deliveryLocation : "",
    paymentTerms: typeof data.paymentTerms === "string" ? data.paymentTerms : "",
    currency: typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : "NGN",
    lines,
  };
}

export async function postPurchaseOrderForm(
  client: SessionQueryClient,
  form: FormRow,
): Promise<{ purchaseOrderId: string; orderIds: string[] }> {
  const { scopeType, scopeId } = resolveOperationalScope(form);
  await requirePermission(client, {
    table: "procurement_permission_grants",
    permissionCode: "procurement.order",
    scopeType,
    scopeId,
  });

  const parsed = parsePurchaseOrderData(form);

  const existing = await client.query<{ id: string }>(
    `SELECT id FROM procurement_purchase_orders
      WHERE tenant_id = bomi.current_tenant_id() AND source_form_instance_id = $1::uuid`,
    [form.id],
  );
  if (existing.rows[0]?.id) {
    return { purchaseOrderId: existing.rows[0].id, orderIds: [] };
  }

  const header = await client.query<{ id: string }>(
    `INSERT INTO procurement_purchase_orders (
       tenant_id, supplier_id, scope_type, scope_id,
       document_number, order_date, required_date, delivery_location, payment_terms,
       currency, subtotal, tax, total, source_form_instance_id, owner_user_account_id
     ) VALUES (
       bomi.current_tenant_id(), $1::uuid, $2, $3::uuid,
       $4, $5::date, $6::date, $7, $8,
       $9, $10::numeric, $11::numeric, $12::numeric, $13::uuid, bomi.current_user_account_id()
     ) RETURNING id`,
    [
      parsed.supplierId,
      scopeType,
      scopeId,
      parsed.documentNumber,
      parsed.orderDate,
      parsed.requiredDate,
      parsed.deliveryLocation,
      parsed.paymentTerms,
      parsed.currency,
      form.subtotal,
      form.tax,
      form.total,
      form.id,
    ],
  );
  const purchaseOrderId = header.rows[0]?.id;
  if (!purchaseOrderId) {
    throw new ApiException(409, "form_posting_failed", "Purchase order header was not created.");
  }

  const orderIds: string[] = [];
  for (let index = 0; index < parsed.lines.length; index += 1) {
    const line = parsed.lines[index]!;
    const lineNumber = index + 1;
    const lineRow = await client.query<{ id: string }>(
      `INSERT INTO procurement_purchase_order_lines (
         tenant_id, purchase_order_id, line_number, item_id, description,
         quantity, unit, unit_cost, line_total
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4,
         $5::numeric, $6, $7::numeric, $8::numeric
       ) RETURNING id`,
      [
        purchaseOrderId,
        lineNumber,
        line.itemId,
        line.description,
        line.qty,
        line.unit,
        line.unitCost,
        line.lineTotal,
      ],
    );

    const requisition = await client.query<{ id: string }>(
      `INSERT INTO procurement_requisitions (
         tenant_id, item_id, quantity, description, scope_type, scope_id, owner_user_account_id
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::numeric, $3, $4, $5::uuid, bomi.current_user_account_id()
       ) RETURNING id`,
      [line.itemId, line.qty, line.description, scopeType, scopeId],
    );
    const requisitionId = requisition.rows[0]?.id;
    if (!requisitionId) {
      throw new ApiException(409, "form_posting_failed", `Line ${lineNumber} requisition was not created.`);
    }

    const order = await client.query<{ id: string }>(
      `INSERT INTO procurement_orders (
         tenant_id, requisition_id, supplier_id, item_id, quantity,
         scope_type, scope_id, owner_user_account_id, purchase_order_id
       ) VALUES (
         bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4::numeric,
         $5, $6::uuid, bomi.current_user_account_id(), $7::uuid
       ) RETURNING id`,
      [
        requisitionId,
        parsed.supplierId,
        line.itemId,
        line.qty,
        scopeType,
        scopeId,
        purchaseOrderId,
      ],
    );
    const orderId = order.rows[0]?.id;
    if (!orderId) {
      throw new ApiException(409, "form_posting_failed", `Line ${lineNumber} order was not created.`);
    }
    orderIds.push(orderId);

    if (lineRow.rows[0]?.id) {
      await client.query(
        `UPDATE procurement_purchase_order_lines
            SET fulfillment_order_id = $3::uuid
          WHERE tenant_id = bomi.current_tenant_id()
            AND id = $1::uuid AND purchase_order_id = $2::uuid`,
        [lineRow.rows[0].id, purchaseOrderId, orderId],
      );
    }

    await insertDocumentLink(client, {
      instanceId: form.id,
      entityType: "procurement_order",
      entityId: orderId,
      relation: "supports",
    });
  }

  await insertDocumentLink(client, {
    instanceId: form.id,
    entityType: "procurement_purchase_order",
    entityId: purchaseOrderId,
    relation: "source",
  });

  if (orderIds.length !== parsed.lines.length) {
    throw new ApiException(
      409,
      "form_posting_incomplete",
      "Not every purchase order line produced a fulfilment order.",
    );
  }

  return { purchaseOrderId, orderIds };
}