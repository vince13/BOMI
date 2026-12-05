import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function ProcurementWorkspace() {
  const [nodes, ps, suppliers, requisitions, orders, receipts, matches] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/suppliers"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/requisitions"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/orders"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/receipts"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/invoice-matches"),
  ]);
  const p = ps.ok ? ps.data : [];
  return (
    <main>
      <PageHeader
        title="Procurement"
        description="Suppliers, requisitions, orders, receipts and invoice matches. A receipt records stock; it does not create invoice, payment or journal. No extra read permission is inferred."
      />
      <DataPanel
        title="Suppliers"
        result={suppliers}
        columns={["name", "scope_type", "scope_id", "owner_user_account_id", "created_at"]}
      />
      <DataPanel
        title="Requisitions"
        result={requisitions}
        columns={["item_id", "quantity", "description", "scope_type", "scope_id", "created_at"]}
      />
      <DataPanel
        title="Purchase orders"
        result={orders}
        columns={[
          "requisition_id",
          "supplier_id",
          "item_id",
          "quantity",
          "scope_type",
          "scope_id",
          "created_at",
        ]}
      />
      <DataPanel
        title="Goods receiving"
        result={receipts}
        columns={[
          "order_id",
          "location_id",
          "scope_type",
          "scope_id",
          "posting_transaction",
          "created_at",
        ]}
      />
      <DataPanel
        title="Invoice matching"
        result={matches}
        columns={["receipt_id", "invoice_id", "scope_type", "scope_id", "created_at"]}
        empty="No invoice match is visible; no match is invented."
      />
      {canAny(p, "procurement.manage_suppliers", nodes) && (
        <ApiForm
          title="Add supplier"
          endpoint="/api/bomi/business-control/procurement/suppliers"
          nodes={nodes}
          fields={[{ name: "name", label: "Supplier name", required: true }]}
          submitLabel="Add supplier"
        />
      )}
      {canAny(p, "procurement.request", nodes) && (
        <ApiForm
          title="Create requisition"
          endpoint="/api/bomi/business-control/procurement/requisitions"
          nodes={nodes}
          fields={[
            { name: "itemId", label: "Inventory item UUID", required: true, type: "uuid" },
            {
              name: "quantity",
              label: "Quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            { name: "description", label: "Description", required: true },
          ]}
          submitLabel="Create requisition"
        />
      )}
      {canAny(p, "procurement.order", nodes) && (
        <ApiForm
          title="Create purchase order"
          endpoint="/api/bomi/business-control/procurement/orders"
          nodes={nodes}
          fields={[
            { name: "requisitionId", label: "Requisition UUID", required: true, type: "uuid" },
            { name: "supplierId", label: "Supplier UUID", required: true, type: "uuid" },
            { name: "itemId", label: "Inventory item UUID", required: true, type: "uuid" },
            {
              name: "quantity",
              label: "Quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
          ]}
          submitLabel="Create order"
        />
      )}
      {canAny(p, "procurement.receive", nodes) && (
        <ApiForm
          title="Record goods receipt"
          endpoint="/api/bomi/business-control/procurement/goods-receipts"
          scope={false}
          fields={[
            { name: "orderId", label: "Purchase order UUID", required: true, type: "uuid" },
            { name: "locationId", label: "Inventory location UUID", required: true, type: "uuid" },
          ]}
          submitLabel="Receive goods"
        />
      )}
    </main>
  );
}
