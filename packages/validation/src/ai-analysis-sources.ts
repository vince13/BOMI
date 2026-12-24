/** Source modules accepted by the database AI analysis citation function. */
export const AI_ANALYSIS_SOURCE_MODULES = [
  "finance",
  "procurement",
  "inventory",
  "asset",
  "food_and_beverage",
  "workforce",
  "workflow",
  "evidence",
  "audit",
  "reporting",
  "hospitality",
  "construction",
] as const;

export type AiAnalysisSourceModule = (typeof AI_ANALYSIS_SOURCE_MODULES)[number];

export interface AiAnalysisSourceTypeDefinition {
  id: string;
  sourceModule: AiAnalysisSourceModule;
  sourceKind: string;
  moduleLabel: string;
  typeLabel: string;
  recordLabel: string;
  help: string;
}

function sourceType(
  sourceModule: AiAnalysisSourceModule,
  sourceKind: string,
  moduleLabel: string,
  typeLabel: string,
  recordLabel: string,
  help: string,
): AiAnalysisSourceTypeDefinition {
  return {
    id: `${sourceModule}:${sourceKind}`,
    sourceModule,
    sourceKind,
    moduleLabel,
    typeLabel,
    recordLabel,
    help,
  };
}

/**
 * Human-readable catalogue of every source kind recognised by bomi.ai_require_source.
 * Labels and help text are shared by the workspace and the server option catalogue.
 */
export const AI_ANALYSIS_SOURCE_TYPES: readonly AiAnalysisSourceTypeDefinition[] = [
  sourceType(
    "finance",
    "finance_journal",
    "Finance",
    "Journal",
    "journal",
    "A finance journal recorded at this level.",
  ),
  sourceType(
    "finance",
    "finance_invoice",
    "Finance",
    "Invoice",
    "invoice",
    "A finance invoice recorded at this level.",
  ),
  sourceType(
    "finance",
    "finance_payment",
    "Finance",
    "Payment",
    "payment",
    "A finance payment recorded at this level.",
  ),
  sourceType(
    "finance",
    "finance_budget",
    "Finance",
    "Budget",
    "budget",
    "A finance budget period recorded at this level.",
  ),
  sourceType(
    "finance",
    "finance_commitment",
    "Finance",
    "Commitment",
    "commitment",
    "A finance commitment recorded at this level.",
  ),
  sourceType(
    "procurement",
    "procurement_order",
    "Procurement",
    "Purchase order",
    "purchase order",
    "A purchase order recorded at this level.",
  ),
  sourceType(
    "procurement",
    "procurement_requisition",
    "Procurement",
    "Purchase requisition",
    "requisition",
    "A purchase requisition recorded at this level.",
  ),
  sourceType(
    "procurement",
    "procurement_receipt",
    "Procurement",
    "Goods receipt",
    "goods receipt",
    "A goods receipt or delivery record at this level.",
  ),
  sourceType(
    "inventory",
    "inventory_movement",
    "Inventory",
    "Stock movement",
    "stock movement",
    "A stock issue, receipt, transfer, or adjustment at this level.",
  ),
  sourceType(
    "inventory",
    "inventory_count",
    "Inventory",
    "Stock count",
    "stock count",
    "A recorded physical stock count at this level.",
  ),
  sourceType(
    "inventory",
    "inventory_item",
    "Inventory",
    "Inventory item",
    "inventory item",
    "A stock item set up at this level.",
  ),
  sourceType("asset", "asset", "Assets", "Asset", "asset", "A fixed asset recorded at this level."),
  sourceType(
    "food_and_beverage",
    "fb_production_batch",
    "Food & beverage",
    "Production batch",
    "production batch",
    "A kitchen production batch recorded at this level.",
  ),
  sourceType(
    "food_and_beverage",
    "fb_service_order",
    "Food & beverage",
    "Service order",
    "service order",
    "A food and beverage service order recorded at this level.",
  ),
  sourceType(
    "food_and_beverage",
    "fb_waste_record",
    "Food & beverage",
    "Waste record",
    "waste record",
    "A food and beverage waste record at this level.",
  ),
  sourceType(
    "food_and_beverage",
    "fb_product",
    "Food & beverage",
    "F&B product",
    "F&B product",
    "A food and beverage product set up at this level.",
  ),
  sourceType(
    "workforce",
    "department",
    "Workforce",
    "Department",
    "department",
    "A workforce department recorded at this level.",
  ),
  sourceType(
    "workforce",
    "employment",
    "Workforce",
    "Employment",
    "employment",
    "A workforce employment record at this level.",
  ),
  sourceType(
    "workforce",
    "assignment",
    "Workforce",
    "Assignment",
    "assignment",
    "A workforce assignment recorded at this level.",
  ),
  sourceType(
    "workflow",
    "workflow_task",
    "Workflow",
    "Workflow task",
    "workflow task",
    "A workflow task recorded at this level.",
  ),
  sourceType(
    "evidence",
    "evidence_object",
    "Evidence",
    "Evidence file",
    "evidence file",
    "An uploaded evidence file registered at this level.",
  ),
  sourceType(
    "audit",
    "audit_event",
    "Audit history",
    "Audit event",
    "audit event",
    "An audit event from the organisation's audit history.",
  ),
  sourceType(
    "reporting",
    "operational_exception",
    "Reporting",
    "Operational exception",
    "operational exception",
    "An operational exception logged at this level.",
  ),
  sourceType(
    "hospitality",
    "hospitality_room",
    "Hospitality",
    "Room",
    "room",
    "A hospitality room set up at this level.",
  ),
  sourceType(
    "hospitality",
    "hospitality_reservation",
    "Hospitality",
    "Reservation",
    "reservation",
    "A hospitality reservation recorded at this level.",
  ),
  sourceType(
    "hospitality",
    "hospitality_stay",
    "Hospitality",
    "Stay",
    "stay",
    "A hospitality stay recorded at this level.",
  ),
  sourceType(
    "hospitality",
    "hospitality_maintenance",
    "Hospitality",
    "Maintenance record",
    "maintenance record",
    "A hospitality maintenance record at this level.",
  ),
  sourceType(
    "construction",
    "construction_project",
    "Construction",
    "Project",
    "construction project",
    "A construction project recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_site",
    "Construction",
    "Site",
    "construction site",
    "A construction site recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_work_package",
    "Construction",
    "Work package",
    "work package",
    "A construction work package recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_activity",
    "Construction",
    "Activity",
    "activity",
    "A construction activity recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_progress_report",
    "Construction",
    "Progress report",
    "progress report",
    "A construction progress report recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_progress_verification",
    "Construction",
    "Progress verification",
    "progress verification",
    "A construction progress verification recorded at this level.",
  ),
  sourceType(
    "construction",
    "construction_delay",
    "Construction",
    "Delay",
    "delay",
    "A construction delay recorded at this level.",
  ),
];

export function findAiAnalysisSourceType(
  sourceModule: string,
  sourceKind: string,
): AiAnalysisSourceTypeDefinition | undefined {
  return AI_ANALYSIS_SOURCE_TYPES.find(
    (entry) => entry.sourceModule === sourceModule && entry.sourceKind === sourceKind,
  );
}
