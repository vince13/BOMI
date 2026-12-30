import Link from "next/link";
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
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { ProcurementSupplierRegisterTable } from "../../../components/procurement/ProcurementSupplierRegisterTable";
import { procurementSupplierContactFields } from "../../../components/procurement/procurement-supplier-fields";
import type { ScopedNameEntry } from "../../../lib/api-form-validation";
import { PageHeader } from "../../../components/PageHeader";
import { ModuleIntelligencePanel } from "../../../components/intelligence/ModuleIntelligencePanel";
import { ContentSection } from "../../../components/ContentSection";
import { ProcurementPrerequisites } from "../../../components/ProcurementPrerequisites";
import { Callout } from "../../../components/Callout";
import { WriteAccessCallout } from "../../../components/WriteAccessCallout";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

function fulfillmentLabel(status: unknown): string {
  const value = String(status ?? "");
  if (value === "received") return "Received";
  if (value === "awaiting_receipt") return "Awaiting receipt";
  return value || "–";
}

function suppliersArchivedQuery(archived: boolean) {
  return archived ? "?archived=true" : "";
}

export default async function ProcurementWorkspace({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const suppliersArchivedView = sp.suppliers === "archive";

  const [
    nodes,
    ps,
    suppliers,
    suppliersRegister,
    requisitions,
    orders,
    receipts,
    matches,
    items,
    invoices,
    orderStatus,
    poDocuments,
    poDocumentLines,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/suppliers"),
    apiGet<JsonRecord[]>(
      `/api/v1/operational/procurement/suppliers${suppliersArchivedQuery(suppliersArchivedView)}`,
    ),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/requisitions"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/orders"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/receipts"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/invoice-matches"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
    apiGet<JsonRecord[]>("/api/v1/operational/finance/invoices"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/purchase-order-status"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/purchase-order-documents"),
    apiGet<JsonRecord[]>("/api/v1/operational/procurement/purchase-order-document-lines"),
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
  const canProcurementWrite =
    canManageSuppliers || canRequest || canOrder || canReceive || canMatch;

  const scopeLabels = new Map(
    nodes.map((node) => [node.id, `${node.name} (${node.scopeType.replaceAll("_", " ")})`]),
  );
  const supplierLabels = suppliers.ok ? labelMap(suppliers.data, "id", ["name"]) : new Map();
  const supplierNameEntries: readonly ScopedNameEntry[] = suppliers.ok
    ? suppliers.data.map((row) => ({
        value: String(row.name ?? ""),
        scopeType: String(row.scope_type ?? ""),
        scopeId: String(row.scope_id ?? ""),
      }))
    : [];
  const suppliersDisplay = suppliersRegister.ok
    ? enrichRowLabels(suppliersRegister.data, [
        { sourceKey: "scope_id", targetKey: "scope_label", lookup: scopeLabels },
      ])
    : [];
  const itemLabels = items.ok ? labelMap(items.data, "id", ["name", "sku"]) : new Map();
  const reqLabels = requisitions.ok
    ? labelMap(requisitions.data, "id", ["description"])
    : new Map();
  const locLabels = locations.ok ? labelMap(locations.data, "id", ["name"]) : new Map();
  const invoiceLabels = invoices.ok ? labelMap(invoices.data, "id", ["description"]) : new Map();
  const orderLabels = orders.ok
    ? new Map(
        orders.data.map((row) => {
          const id = String(row.id);
          const supplier = supplierLabels.get(String(row.supplier_id)) ?? "";
          const item = itemLabels.get(String(row.item_id)) ?? "";
          const parts = [supplier, item].filter(Boolean);
          return [id, parts.length ? parts.join(" · ") : `Order ${id.slice(0, 8)}…`];
        }),
      )
    : new Map<string, string>();
  const receiptLabels = receipts.ok
    ? new Map(
        receipts.data.map((row) => {
          const id = String(row.id);
          const order =
            orderLabels.get(String(row.order_id)) ?? `order ${String(row.order_id).slice(0, 8)}…`;
          return [id, `Receipt · ${order}`];
        }),
      )
    : new Map<string, string>();

  const requisitionsDisplay = requisitions.ok
    ? enrichRowLabels(requisitions.data, [
        { sourceKey: "item_id", targetKey: "item_label", lookup: itemLabels },
      ])
    : [];
  const ordersDisplay = orders.ok
    ? enrichRowLabels(orders.data, [
        { sourceKey: "supplier_id", targetKey: "supplier_label", lookup: supplierLabels },
        { sourceKey: "item_id", targetKey: "item_label", lookup: itemLabels },
        { sourceKey: "requisition_id", targetKey: "requisition_label", lookup: reqLabels },
      ])
    : [];
  const receiptsDisplay = receipts.ok
    ? enrichRowLabels(receipts.data, [
        { sourceKey: "order_id", targetKey: "order_label", lookup: orderLabels },
        { sourceKey: "location_id", targetKey: "location_label", lookup: locLabels },
      ])
    : [];
  const matchesDisplay = matches.ok
    ? enrichRowLabels(matches.data, [
        { sourceKey: "receipt_id", targetKey: "receipt_label", lookup: receiptLabels },
        { sourceKey: "invoice_id", targetKey: "invoice_label", lookup: invoiceLabels },
      ])
    : [];

  const orderStatusDisplay = orderStatus.ok
    ? {
        ok: true as const,
        data: orderStatus.data.map((row) => ({
          ...row,
          fulfillment_status: fulfillmentLabel(row.fulfillment_status),
        })),
      }
    : orderStatus;

  const poDocumentsDisplay = poDocuments.ok
    ? {
        ok: true as const,
        data: poDocuments.data.map((row) => {
          const number =
            typeof row.document_number === "string" && row.document_number.trim()
              ? row.document_number.trim()
              : "–";
          const supplier =
            typeof row.supplier_name === "string" ? row.supplier_name : "–";
          const formId =
            typeof row.source_form_instance_id === "string"
              ? row.source_form_instance_id
              : null;
          return {
            ...row,
            po_label: number !== "–" ? `${number} · ${supplier}` : supplier,
            origin_label: formId ? "Approved form" : "Direct procurement",
            form_path: formId ? `/forms/${formId}` : "–",
            fulfillment_status: fulfillmentLabel(row.fulfillment_status),
          };
        }),
      }
    : poDocuments;

  const poLinesDisplay = poDocumentLines.ok
    ? {
        ok: true as const,
        data: poDocumentLines.data.map((row) => ({
          ...row,
          fulfillment_status: fulfillmentLabel(row.fulfillment_status),
        })),
      }
    : poDocumentLines;

  const receiveConfirm =
    "Receiving posts stock for the full purchase order quantity. You cannot receive the same order twice.";

  const formButton = { variant: "text" as const };

  const supplierForm = (
    <ApiForm
      title="New supplier"
      description="Register a supplier for purchase orders at the scope you choose. Phone, address, account number, and bank are required; email is optional. Names must be unique per scope."
      endpoint="/api/bomi/business-control/procurement/suppliers"
      nodes={nodes}
      fields={procurementSupplierContactFields}
      uniqueNames={[{ field: "name", existing: supplierNameEntries }]}
      submitLabel="Add supplier"
      testId="form-Add supplier"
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
          placeholder: "e.g. 10",
        },
        {
          name: "description",
          label: "Description",
          required: true,
          placeholder: "Why you need this stock, e.g. Weekly produce order",
        },
      ]}
      submitLabel="Create requisition"
    />
  );
  const orderForm = (
    <ApiForm
      title="New purchase order"
      description="Turn an approved internal request into an order with a chosen supplier."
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

  const supplierDescription = canManageSuppliers
    ? "Suppliers for purchase orders at each organisation scope. Expand a row for address and banking. Archive suppliers you no longer use — they stay on past orders but disappear from pickers."
    : "Procurement suppliers for purchase orders. Daily expense vendors on Forms are a separate register.";

  return (
    <main>
      <PageHeader
        title="Procurement"
        description="Request stock, place orders with suppliers, receive goods into inventory, and optionally tie receipts to finance invoices."
      />
      <ModuleIntelligencePanel moduleKey="procurement" nodes={nodes} permissions={p} />
      <Callout tone="info" title="Typical flow">
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
          <li>Add suppliers if none are listed yet.</li>
          <li>Create a requisition for the stock you need.</li>
          <li>Raise a purchase order from that requisition and pick a supplier.</li>
          <li>When goods arrive, record a goods receipt to increase stock.</li>
          <li>Optionally match the receipt to a finance invoice for three-way alignment.</li>
        </ol>
      </Callout>
      <Callout tone="info" title="How stock changes">
        Creating a purchase order does not increase stock. Stock is posted only when you record a
        goods receipt. Each order can be received once for its full quantity (partial receipts need
        a future schema change).
      </Callout>
      <ProcurementPrerequisites
        nodes={nodes}
        itemOptions={itemOpts}
        locationOptions={locOpts}
        canManageInventory={manageInventory}
      />
      {!poDocuments.ok && poDocuments.code === "database_schema_not_provisioned" ? (
        <Callout tone="warn" title="Purchase order documents need database migrations">
          <p className="text-sm">
            Multi-line purchase order tables are not on this database yet. An operator must apply
            migrations <code className="text-xs">0085</code> and <code className="text-xs">0086</code>{" "}
            (forms canonical posting) before headers and lines can load. This is unrelated to AI
            governance migrations.
          </p>
        </Callout>
      ) : null}
      <ContentSection title="Order pipeline">
        <DataPanel
          title="Purchase order documents"
          description="Multi-line purchase orders (including forms-approved POs) with supplier, totals, and receipt progress. Legacy single-item orders remain in the list below."
          className="mt-0"
          result={poDocumentsDisplay}
          columns={[
            "po_label",
            "line_count",
            "total",
            "currency",
            "fulfillment_status",
            "origin_label",
            "form_path",
            "created_at",
          ]}
          empty="No multi-line purchase orders yet. Approve a purchase order form or wait for a future direct multi-line workflow."
        />
        <DataPanel
          title="Purchase order lines"
          description="Line detail for posted multi-line purchase orders in your scope."
          className="mt-0"
          result={poLinesDisplay}
          columns={[
            "document_number",
            "line_number",
            "item_name",
            "description",
            "quantity",
            "fulfillment_status",
          ]}
          empty="No purchase order lines are visible yet."
        />
        <DataPanel
          title="Fulfilment orders (status)"
          description="Each legacy fulfilment row tied to one stock item — used for goods receipt until fully consolidated under document headers."
          className="mt-0"
          result={orderStatusDisplay}
          columns={["item_name", "supplier_name", "quantity", "fulfillment_status", "created_at"]}
          empty="No purchase orders yet."
        />
      </ContentSection>
      <Callout tone="info" title="Suppliers vs daily expense vendors">
        <p className="text-sm">
          <strong>Procurement suppliers</strong> (this page) power purchase orders.{" "}
          <strong>Daily expense vendors</strong> live on Forms. Registers stay separate, but you can{" "}
          <strong>Register as a Procurement supplier</strong> on a saved expense vendor to copy name and
          contact details once. After that, edit each register independently.
        </p>
      </Callout>
      <ContentSection title="Procurement records">
        <ProcurementSupplierRegisterTable
          title="Suppliers"
          description={supplierDescription}
          className="mt-0"
          rows={suppliersDisplay}
          nodes={nodes}
          canManage={canManageSuppliers}
          archivedView={suppliersArchivedView}
          supplierNameEntries={supplierNameEntries}
          empty={
            suppliersArchivedView ? "No archived suppliers." : "No suppliers yet."
          }
          testId="table-Suppliers"
          create={
            canManageSuppliers
              ? { ...formButton, label: "Add supplier", form: supplierForm }
              : undefined
          }
        />
        <DataPanel
          title="Requisitions"
          description="Internal requests for stock before you commit to a supplier or purchase order."
          className="mt-0"
          create={
            canRequest
              ? { ...formButton, label: "Create requisition", form: requisitionForm }
              : undefined
          }
          result={requisitions.ok ? { ok: true as const, data: requisitionsDisplay } : requisitions}
          columns={["description", "item_label", "quantity", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Purchase orders"
          description="Committed buys linked to a requisition, supplier, and item. Stock is not updated until you receive goods."
          className="mt-0"
          create={
            canOrder
              ? { ...formButton, label: "Create purchase order", form: orderForm }
              : undefined
          }
          result={orders.ok ? { ok: true as const, data: ordersDisplay } : orders}
          columns={[
            "supplier_label",
            "item_label",
            "quantity",
            "requisition_label",
            "scope_type",
            "created_at",
          ]}
        />
        <DataPanel
          title="Goods receiving"
          description="Confirm delivery against a purchase order and post the full order quantity into a storage location."
          className="mt-0"
          create={
            canReceive
              ? { ...formButton, label: "Record goods receipt", form: receiptForm }
              : undefined
          }
          result={receipts.ok ? { ok: true as const, data: receiptsDisplay } : receipts}
          columns={["order_label", "location_label", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Invoice matching"
          description="Links a goods receipt to a finance invoice for audit — it does not pay the invoice or post the ledger."
          className="mt-0"
          create={
            canMatch
              ? { ...formButton, label: "Match receipt to invoice", form: matchForm }
              : undefined
          }
          result={matches.ok ? { ok: true as const, data: matchesDisplay } : matches}
          columns={["receipt_label", "invoice_label", "scope_type", "created_at"]}
          empty="No invoice match is visible."
        />
      </ContentSection>
      {!canProcurementWrite ? (
        <WriteAccessCallout>
          You can browse procurement lists when read access is granted. To add suppliers,
          requisitions, orders, or receipts, ask a tenant administrator to assign the right
          procurement permissions in{" "}
          <Link href="/management/access" className="font-medium text-[var(--bomi-copper)]">
            Access & permissions
          </Link>
          .
        </WriteAccessCallout>
      ) : null}
    </main>
  );
}
