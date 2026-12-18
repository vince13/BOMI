import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import {
  inventoryItemsToOptions,
  ordersToOptions,
  locationsToOptions,
  invoicesToOptions,
  receiptsToOptions,
  requisitionsToOptions,
} from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { ContentSection } from "../../../components/ContentSection";
import { ProcurementPrerequisites } from "../../../components/ProcurementPrerequisites";
import { Callout } from "../../../components/Callout";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function ProcurementWorkspace() {
  const [nodes, ps, suppliers, requisitions, orders, receipts, matches, items, invoices, orderStatus] =
    await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/suppliers"),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/requisitions"),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/orders"),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/receipts"),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/invoice-matches"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
      apiGet<JsonRecord[]>("/api/v1/operational/finance/invoices"),
      apiGet<JsonRecord[]>("/api/v1/operational/procurement/purchase-order-status"),
    ]);
  const p = ps.ok ? ps.data : [];
  const itemOpts = items.ok ? inventoryItemsToOptions(items.data) : [];
  const reqOpts = requisitions.ok ? requisitionsToOptions(requisitions.data) : [];
  const orderOpts = orders.ok ? ordersToOptions(orders.data) : [];
  const receiptOpts = receipts.ok ? receiptsToOptions(receipts.data) : [];
  const invoiceOpts = invoices.ok ? invoicesToOptions(invoices.data) : [];
  const [locations] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
  ]);
  const locOpts = locations.ok ? locationsToOptions(locations.data) : [];
  const manageInventory = canAny(p, "inventory.manage", nodes);
  const canManageSuppliers = canAny(p, "procurement.manage_suppliers", nodes);
  const canRequest = canAny(p, "procurement.request", nodes);
  const canOrder = canAny(p, "procurement.order", nodes);
  const canReceive = canAny(p, "procurement.receive", nodes);
  const canMatch = canAny(p, "procurement.match_invoice", nodes);
  const receiveConfirm =
    "Receiving posts stock for the full purchase order quantity. You cannot receive the same order twice.";

  const supplierForm = (
    <ApiForm
      title="New supplier"
      endpoint="/api/bomi/business-control/procurement/suppliers"
      nodes={nodes}
      fields={[{ name: "name", label: "Supplier name", required: true }]}
      submitLabel="Add supplier"
    />
  );
  const requisitionForm = (
    <ApiForm
      title="New requisition"
      endpoint="/api/bomi/business-control/procurement/requisitions"
      nodes={nodes}
      fields={[
        {
          name: "itemId",
          label: "Stock item",
          required: true,
          type: "remoteEntity",
          remoteListKind: "inventory-items",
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
  );
  const orderForm = (
    <ApiForm
      title="New purchase order"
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
          type: "remoteEntity",
          remoteListKind: "procurement-suppliers",
        },
        {
          name: "itemId",
          label: "Stock item",
          required: true,
          type: "remoteEntity",
          remoteListKind: "inventory-items",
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
  );
  const receiptForm = (
    <ApiForm
      title="New goods receipt"
      endpoint="/api/bomi/business-control/procurement/goods-receipts"
      scope={false}
      confirmBeforeSubmit={receiveConfirm}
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
  );
  const matchForm = (
    <ApiForm
      title="New invoice match"
      description="Creates a link only. It does not approve the invoice, record payment, or post a journal."
      endpoint="/api/bomi/business-control/procurement/invoice-matches"
      nodes={nodes}
      fields={[
        {
          name: "receiptId",
          label: "Goods receipt",
          required: true,
          type: "entity",
          entityOptions: receiptOpts,
        },
        {
          name: "invoiceId",
          label: "Invoice",
          required: true,
          type: "entity",
          entityOptions: invoiceOpts,
        },
      ]}
      submitLabel="Record match"
      testId="form-procurement-invoice-match"
    />
  );

  return (
    <main>
      <PageHeader
        title="Procurement"
        description="Request stock, place orders, receive goods into inventory, and optionally match receipts to finance invoices."
      />
      <Callout tone="info" title="How stock changes">
        Creating a purchase order does not increase stock. Stock is posted only when you record a
        goods receipt. Each order can be received once for its full quantity (partial receipts need a
        future schema change).
      </Callout>
      <ProcurementPrerequisites
        nodes={nodes}
        itemOptions={itemOpts}
        locationOptions={locOpts}
        canManageInventory={manageInventory}
      />
      <ContentSection title="Order pipeline">
        <DataPanel
          title="Purchase orders (status)"
          className="mt-0"
          result={orderStatus}
          columns={[
            "item_name",
            "supplier_name",
            "quantity",
            "fulfillment_status",
            "created_at",
          ]}
          empty="No purchase orders yet."
        />
      </ContentSection>
      <ContentSection title="Procurement records">
        <DataPanel
          title="Suppliers"
          className="mt-0"
          create={canManageSuppliers ? { label: "Add supplier", form: supplierForm } : undefined}
          result={suppliers}
          columns={["name", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Requisitions"
          className="mt-0"
          create={canRequest ? { label: "Create requisition", form: requisitionForm } : undefined}
          result={requisitions}
          columns={["description", "quantity", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Purchase orders"
          className="mt-0"
          create={canOrder ? { label: "Create purchase order", form: orderForm } : undefined}
          result={orders}
          columns={["quantity", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Goods receiving"
          className="mt-0"
          create={canReceive ? { label: "Record goods receipt", form: receiptForm } : undefined}
          result={receipts}
          columns={["scope_type", "created_at"]}
        />
        <DataPanel
          title="Invoice matching"
          className="mt-0"
          create={canMatch ? { label: "Match receipt to invoice", form: matchForm } : undefined}
          result={matches}
          columns={["scope_type", "created_at"]}
          empty="No invoice match is visible."
        />
      </ContentSection>
    </main>
  );
}