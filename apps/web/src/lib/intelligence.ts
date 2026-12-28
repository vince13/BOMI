import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "./api-form-scope";
import type { JsonRecord } from "./records";
import type { NodeChoice } from "./organisation.server";

export interface ChoiceOption {
  id: string;
  label: string;
  detail?: string;
  /** Extra searchable text that is not shown in the option label. */
  searchText?: string;
}

export interface AnalysisSourceTypeOption {
  id: string;
  sourceModule: string;
  sourceKind: string;
  moduleLabel: string;
  typeLabel: string;
  recordLabel: string;
  help: string;
}

export const ANALYSIS_KIND_OPTIONS = [
  {
    value: "explanation",
    label: "Explanation",
    description: "Clarify what a record, figure or variance means.",
    example: "Explain why supplier payments were higher than the budget this month.",
  },
  {
    value: "anomaly",
    label: "Anomaly",
    description: "Flag something unusual that deserves a closer look.",
    example: "Flag the stock count variance for the main store room.",
  },
  {
    value: "risk",
    label: "Risk",
    description: "Describe a possible exposure or control weakness.",
    example: "Describe the risk of paying invoices before goods receipts are recorded.",
  },
  {
    value: "forecast",
    label: "Forecast",
    description: "Project a likely future outcome from the cited records.",
    example: "Forecast next month's cash need from open commitments and budgets.",
  },
  {
    value: "recommendation",
    label: "Recommendation",
    description: "Suggest a practical next step for a person to review.",
    example: "Recommend which open purchase orders to follow up first.",
  },
] as const;

export type AnalysisKind = (typeof ANALYSIS_KIND_OPTIONS)[number]["value"];

export function analysisKindOption(value: string) {
  return ANALYSIS_KIND_OPTIONS.find((option) => option.value === value);
}

export function analysisKindLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return analysisKindOption(key)?.label ?? humanizeKey(key, "Analysis");
}

export function humanizeKey(value: unknown, fallback = "Not recorded"): string {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  return raw.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

export function proposalKindLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  const labels: Record<string, string> = {
    organisation_structure: "Organisation structure",
    department: "Department",
    position: "Position",
    workflow: "Workflow",
    control: "Control",
    kpi: "KPI",
    industry_requirement: "Industry requirement",
  };
  return labels[key] ?? humanizeKey(key, "Proposal");
}

const MODULE_LABELS: Record<string, string> = {
  finance: "Finance",
  procurement: "Procurement",
  inventory: "Inventory",
  asset: "Assets",
  food_and_beverage: "Food & beverage",
  workforce: "Workforce",
  workflow: "Workflow",
  evidence: "Evidence",
  audit: "Audit history",
  reporting: "Reporting",
  hospitality: "Hospitality",
  construction: "Construction",
};

const SOURCE_KIND_LABELS: Record<string, string> = {
  finance_journal: "Journal",
  finance_invoice: "Invoice",
  finance_payment: "Payment",
  finance_budget: "Budget",
  finance_commitment: "Commitment",
  procurement_order: "Purchase order",
  procurement_requisition: "Purchase requisition",
  procurement_receipt: "Goods receipt",
  inventory_movement: "Stock movement",
  inventory_count: "Stock count",
  inventory_item: "Inventory item",
  asset: "Asset",
  fb_production_batch: "Production batch",
  fb_service_order: "Service order",
  fb_waste_record: "Waste record",
  fb_product: "F&B product",
  department: "Department",
  employment: "Employment",
  assignment: "Assignment",
  workflow_task: "Workflow task",
  evidence_object: "Evidence file",
  audit_event: "Audit event",
  operational_exception: "Operational exception",
  hospitality_room: "Room",
  hospitality_reservation: "Reservation",
  hospitality_stay: "Stay",
  hospitality_maintenance: "Maintenance record",
  construction_project: "Project",
  construction_site: "Site",
  construction_work_package: "Work package",
  construction_activity: "Activity",
  construction_progress_report: "Progress report",
  construction_progress_verification: "Progress verification",
  construction_delay: "Delay",
};

export function sourceModuleLabel(value: unknown): string {
  const raw = String(value ?? "").trim();
  return MODULE_LABELS[raw] ?? humanizeKey(raw, "Business area");
}

export function sourceKindLabel(value: unknown): string {
  const raw = String(value ?? "").trim();
  return SOURCE_KIND_LABELS[raw] ?? humanizeKey(raw, "Record type");
}

export function citedSourceLabel(sourceModule: unknown, sourceKind: unknown): string {
  const moduleLabel = sourceModuleLabel(sourceModule);
  const kindLabel = sourceKindLabel(sourceKind);
  return `${moduleLabel} · ${kindLabel}`;
}

export function truncateText(value: unknown, maxLength = 96): string {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function choiceDate(value: unknown): string {
  const raw = typeof value === "string" ? value : "";
  if (!raw) return "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function scopeLevelLabel(scopeType: unknown): string {
  const key = String(scopeType ?? "").trim() as FormScopeType;
  return SCOPE_LEVEL_GUIDE[key]?.label ?? humanizeKey(key, "Organisational level");
}

export function scopeLabel(
  nodes: readonly NodeChoice[],
  scopeType: unknown,
  scopeId: unknown,
): string {
  const type = String(scopeType ?? "").trim();
  const id = String(scopeId ?? "").trim();
  const node = nodes.find((entry) => entry.scopeType === type && entry.id === id);
  const level = scopeLevelLabel(type);
  if (node) return `${node.name} (${level})`;
  return `${level} · place not visible`;
}

function sameScope(row: JsonRecord, scopeType: string, scopeId: string): boolean {
  return String(row.scope_type ?? "") === scopeType && String(row.scope_id ?? "") === scopeId;
}

export function buildModelOptions(
  models: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
): ChoiceOption[] {
  if (!scopeType || !scopeId) return [];
  return models
    .filter((row) => sameScope(row, scopeType, scopeId))
    .map((row) => {
      const provider = String(row.provider_label ?? "").trim();
      const version = String(row.version_label ?? "").trim();
      const label = [provider, version].filter(Boolean).join(" — ") || "Model label";
      const registered = choiceDate(row.created_at);
      return {
        id: String(row.id ?? ""),
        label,
        ...(registered ? { detail: `Registered ${registered}` } : {}),
      };
    })
    .filter((option) => option.id)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function buildPromptOptions(
  prompts: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
  modelVersionId: string,
): ChoiceOption[] {
  if (!scopeType || !scopeId || !modelVersionId) return [];
  return prompts
    .filter(
      (row) =>
        sameScope(row, scopeType, scopeId) && String(row.model_version_id ?? "") === modelVersionId,
    )
    .map((row) => {
      const fullText = String(row.prompt_text ?? "").trim();
      const label = truncateText(fullText, 96) || "Untitled prompt";
      const saved = choiceDate(row.created_at);
      return {
        id: String(row.id ?? ""),
        label,
        ...(saved ? { detail: `Saved ${saved}` } : {}),
        ...(fullText ? { searchText: fullText } : {}),
      };
    })
    .filter((option) => option.id)
    .sort((left, right) => right.label.localeCompare(left.label));
}

export function modelLabelMap(models: readonly JsonRecord[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of models) {
    const id = String(row.id ?? "");
    if (!id) continue;
    const provider = String(row.provider_label ?? "").trim();
    const version = String(row.version_label ?? "").trim();
    map.set(id, [provider, version].filter(Boolean).join(" — ") || "Model label");
  }
  return map;
}

export function resolveModelLabel(
  labels: ReadonlyMap<string, string>,
  modelVersionId: unknown,
): string {
  const id = String(modelVersionId ?? "");
  return labels.get(id) ?? "Model not visible";
}

export function buildSourceAreaOptions(
  types: readonly AnalysisSourceTypeOption[],
): { id: string; label: string }[] {
  const seen = new Set<string>();
  const areas: { id: string; label: string }[] = [];
  for (const type of types) {
    if (seen.has(type.sourceModule)) continue;
    seen.add(type.sourceModule);
    areas.push({ id: type.sourceModule, label: type.moduleLabel });
  }
  return areas;
}

export function sourceTypesForArea(
  types: readonly AnalysisSourceTypeOption[],
  sourceModule: string,
): AnalysisSourceTypeOption[] {
  return types.filter((type) => type.sourceModule === sourceModule);
}

export type FormErrors = Record<string, string>;

export interface ModelFormValues {
  scopeType: string;
  scopeId: string;
  providerLabel: string;
  versionLabel: string;
}

export function validateModelForm(values: ModelFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this model label belongs.";
  }
  const provider = values.providerLabel.trim();
  if (!provider) {
    errors.providerLabel = "Enter the provider label, for example OpenAI or Internal template.";
  } else if (provider.length > 200) {
    errors.providerLabel = "Provider label must be 200 characters or fewer.";
  }
  const version = values.versionLabel.trim();
  if (!version) {
    errors.versionLabel = "Enter a version label, for example gpt-4.1-mini or internal-v2.";
  } else if (version.length > 200) {
    errors.versionLabel = "Version label must be 200 characters or fewer.";
  }
  return errors;
}

export interface PromptFormValues {
  scopeType: string;
  scopeId: string;
  modelVersionId: string;
  promptText: string;
}

export function validatePromptForm(values: PromptFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this prompt version belongs.";
  }
  if (!values.modelVersionId.trim()) {
    errors.modelVersionId = "Choose the model label this prompt is written for.";
  }
  const prompt = values.promptText.trim();
  if (!prompt) {
    errors.promptText = "Write the prompt text you want to save.";
  } else if (prompt.length > 20_000) {
    errors.promptText = "Prompt text must be 20,000 characters or fewer.";
  }
  return errors;
}

export interface AnalysisFormValues {
  scopeType: string;
  scopeId: string;
  analysisKind: string;
  modelVersionId: string;
  promptVersionId: string;
  sourceModule: string;
  sourceKind: string;
  sourceId: string;
  assumptions: string;
  uncertainty: string;
  interpretation: string;
}

export function validateAnalysisForm(values: AnalysisFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this analysis belongs.";
  }
  if (!analysisKindOption(values.analysisKind)) {
    errors.analysisKind = "Choose the kind of analysis you are recording.";
  }
  if (!values.modelVersionId.trim()) {
    errors.modelVersionId = "Choose a model label at this level.";
  }
  if (!values.promptVersionId.trim()) {
    errors.promptVersionId = "Choose a prompt version saved for that model at this level.";
  }
  if (!values.sourceModule.trim()) {
    errors.sourceModule = "Choose the business area that holds the record.";
  }
  if (!values.sourceKind.trim()) {
    errors.sourceKind = "Choose the type of record this analysis relies on.";
  }
  if (!values.sourceId.trim()) {
    errors.sourceId = "Select the record this analysis relies on.";
  }
  const assumptions = values.assumptions.trim();
  if (!assumptions) {
    errors.assumptions = "Describe what you are assuming to be true.";
  } else if (assumptions.length > 10_000) {
    errors.assumptions = "Assumptions must be 10,000 characters or fewer.";
  }
  const uncertainty = values.uncertainty.trim();
  if (!uncertainty) {
    errors.uncertainty = "Describe what could make this interpretation incomplete or wrong.";
  } else if (uncertainty.length > 10_000) {
    errors.uncertainty = "Uncertainty must be 10,000 characters or fewer.";
  }
  const interpretation = values.interpretation.trim();
  if (!interpretation) {
    errors.interpretation = "Write your interpretation in plain language.";
  } else if (interpretation.length > 20_000) {
    errors.interpretation = "Interpretation must be 20,000 characters or fewer.";
  }
  return errors;
}

export function firstErrorField(errors: FormErrors): string | null {
  const keys = Object.keys(errors);
  return keys.length > 0 ? (keys[0] ?? null) : null;
}

interface ErrorBody {
  code?: unknown;
  message?: unknown;
}

export function friendlyRequestError(status: number, body: unknown): string {
  const record =
    typeof body === "object" && body !== null ? (body as ErrorBody) : ({} as ErrorBody);
  const code = typeof record.code === "string" ? record.code : "";
  if (status === 401 || code === "unauthenticated" || code === "session_expired") {
    return "Your session has ended. Sign in again; nothing was submitted.";
  }
  if (code === "permission_denied" || status === 403) {
    return "You do not have permission to do this at the selected level. Nothing was saved. Ask an administrator to check your access.";
  }
  if (code === "ai_model_scope_mismatch") {
    return "That model label is not registered at the selected level. Choose a model label from this level; nothing was saved.";
  }
  if (code === "ai_access_not_granted") {
    return "The server refused this entry. Check that you can record analyses at this level and can read the cited record's area. Nothing was saved.";
  }
  if (status === 503 || code === "service_unavailable") {
    return "BOMI is temporarily unavailable. Nothing was saved; your entries are still here.";
  }
  if (code === "validation_failed" || status === 400) {
    return "Some details were not accepted. Check the fields and try again; nothing was saved.";
  }
  return "The request could not be completed. Nothing was saved; your entries are still here.";
}

export function defaultScope(nodes: readonly NodeChoice[]): {
  scopeType: string;
  scopeId: string;
} {
  const first = nodes[0];
  return first ? { scopeType: first.scopeType, scopeId: first.id } : { scopeType: "", scopeId: "" };
}

export type BomiPostResult =
  { ok: true; data: unknown } | { ok: false; status: number; body: unknown };

export type BomiGetResult = BomiPostResult;

export async function getBomiJson(path: string): Promise<BomiGetResult> {
  try {
    const response = await fetch(path, {
      method: "GET",
      credentials: "same-origin",
      headers: {
        accept: "application/json",
        "x-bomi-request": "1",
      },
    });
    const parsed = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, status: response.status, body: parsed };
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export async function deleteBomiJson(path: string): Promise<BomiPostResult> {
  try {
    const response = await fetch(path, {
      method: "DELETE",
      credentials: "same-origin",
      headers: {
        accept: "application/json",
        "x-bomi-request": "1",
      },
    });
    const parsed = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, status: response.status, body: parsed };
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export async function patchBomiJson(path: string, body: unknown): Promise<BomiPostResult> {
  try {
    const response = await fetch(path, {
      method: "PATCH",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "x-bomi-request": "1",
      },
      body: JSON.stringify(body),
    });
    const parsed = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, status: response.status, body: parsed };
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

export async function postBomiJson(path: string, body: unknown): Promise<BomiPostResult> {
  try {
    const response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "x-bomi-request": "1",
      },
      body: JSON.stringify(body),
    });
    const parsed = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, status: response.status, body: parsed };
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}
