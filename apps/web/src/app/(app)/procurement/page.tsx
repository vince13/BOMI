import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import {
  inventoryItemsToOptions,
  ordersToOptions,
  locationsToOptions,
  requisitionsToOptions,
  suppliersToOptions,
} from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { ProcurementPrerequisites } from "../../../components/ProcurementPrerequisites";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function ProcurementWorkspace() {
  const [nodes, ps, suppliers, requisitions, orders, receipts, matches, items] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/suppliers"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/requisitions"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/orders"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/receipts"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/invoice-matches"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
  ]);
  const p = ps.ok ? ps.data : [];
  const itemOpts = items.ok ? inventoryItemsToOptions(items.data) : [];
  const supplierOpts = suppliers.ok ? suppliersToOptions(suppliers.data) : [];
  const reqOpts = requisitions.ok ? requisitionsToOptions(requisitions.data) : [];
  const orderOpts = orders.ok ? ordersToOptions(orders.data) : [];
  const [locations] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
  ]);
  const locOpts = locations.ok ? locationsToOptions(locations.data) : [];
  const manageInventory = canAny(p, "inventory.manage", nodes);

  return (
    <main>
      <PageHeader
        title="Procurement"
        description="Suppliers, requisitions, orders, receipts and invoice matches. A receipt records stock; it does not create invoice, payment or journal."
      />
      <ProcurementPrerequisites
        nodes={nodes}
        itemOptions={itemOpts}
        locationOptions={locOpts}
        canManageInventory={manageInventory}
      />
      <DataPanel
        title="Suppliers"
        result={suppliers}
        columns={["name", "scope_type", "created_at"]}
      />
      <DataPanel
        title="Requisitions"
        result={requisitions}
        columns={["description", "quantity", "scope_type", "created_at"]}
      />
      <DataPanel
        title="Purchase orders"
        result={orders}
        columns={["quantity", "scope_type", "created_at"]}
      />
      <DataPanel title="Goods receiving" result={receipts} columns={["scope_type", "created_at"]} />
      <DataPanel
        title="Invoice matching"
        result={matches}
        columns={["scope_type", "created_at"]}
        empty="No invoice match is visible."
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
            {
              name: "itemId",
              label: "Stock item",
              required: true,
              type: "entity",
              entityOptions: itemOpts,
            },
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
            {
              name: "requisitionId",
              label: "Requisition",
              required: true,
              type: "entity",
              entityOptions: reqOpts,
            },
            {
              name: "supplierId",
              label: "Supplier",
              required: true,
              type: "entity",
              entityOptions: supplierOpts,
            },
            {
              name: "itemId",
              label: "Stock item",
              required: true,
              type: "entity",
              entityOptions: itemOpts,
            },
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
            {
              name: "orderId",
              label: "Purchase order",
              required: true,
              type: "entity",
              entityOptions: orderOpts,
            },
            {
              name: "locationId",
              label: "Receive at location",
              required: true,
              type: "entity",
              entityOptions: locOpts,
            },
          ]}
          submitLabel="Receive goods"
        />
      )}
    </main>
  );
}