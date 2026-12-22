export type OperationalExceptionSourceType = {
  id: string;
  label: string;
  sourceModule: string;
  sourceKind: string;
  remoteListKind: string | null;
  recordLabel: string;
  recordHelp: string;
};

/** Pilot-friendly sources backed by bomi.reporting_require_source validation. */
export const OPERATIONAL_EXCEPTION_SOURCE_TYPES: readonly OperationalExceptionSourceType[] = [
  {
    id: "inventory:inventory_item",
    label: "Inventory item",
    sourceModule: "inventory",
    sourceKind: "inventory_item",
    remoteListKind: "inventory-items",
    recordLabel: "Item",
    recordHelp: "The product or material this exception refers to.",
  },
  {
    id: "procurement:procurement_order",
    label: "Purchase order",
    sourceModule: "procurement",
    sourceKind: "procurement_order",
    remoteListKind: "procurement-orders",
    recordLabel: "Purchase order",
    recordHelp: "The PO that does not match delivery, price, or approval expectations.",
  },
  {
    id: "procurement:procurement_receipt",
    label: "Goods receipt",
    sourceModule: "procurement",
    sourceKind: "procurement_receipt",
    remoteListKind: "procurement-receipts",
    recordLabel: "Receipt",
    recordHelp: "A delivery or GRN record that looks incomplete or incorrect.",
  },
  {
    id: "workflow:workflow_task",
    label: "Workflow task",
    sourceModule: "workflow",
    sourceKind: "workflow_task",
    remoteListKind: "workflow-tasks",
    recordLabel: "Task",
    recordHelp: "An approval or workflow step that stalled or was handled incorrectly.",
  },
  {
    id: "food_and_beverage:fb_service_order",
    label: "F&B service order",
    sourceModule: "food_and_beverage",
    sourceKind: "fb_service_order",
    remoteListKind: "fb-service-orders",
    recordLabel: "Service order",
    recordHelp: "A service-period or outlet order that does not reconcile.",
  },
  {
    id: "food_and_beverage:fb_product",
    label: "F&B product",
    sourceModule: "food_and_beverage",
    sourceKind: "fb_product",
    remoteListKind: "fb-products",
    recordLabel: "Product",
    recordHelp: "A menu or production product record with a data issue.",
  },
  {
    id: "finance:finance_invoice",
    label: "Finance invoice",
    sourceModule: "finance",
    sourceKind: "finance_invoice",
    remoteListKind: "finance-invoices",
    recordLabel: "Invoice",
    recordHelp: "An invoice that does not match orders, receipts, or payments.",
  },
];