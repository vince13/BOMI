import {
  AI_ANALYSIS_SOURCE_TYPES,
  findAiAnalysisSourceType,
  type AiAnalysisSourceTypeDefinition,
} from "@bomi/validation";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { grantTableForPermissionCode } from "../../organisation/application/permission-grant-table";
import {
  permissionGranted,
  type PermissionRequirement,
} from "../../organisation/application/require-permission";
import type { AiAnalysisNodeScopeType } from "../../../api/ai-source-query";

export interface AiSourceRecordOption {
  id: string;
  label: string;
  detail?: string;
}

type AiSourceRow = Record<string, unknown>;

interface AiAnalysisSourceQueryConfig {
  table: string;
  permissionCode: string;
  /** Where the underlying read permission must be held to cite this source. */
  grantScope: "analysis" | "tenant";
  searchColumns: readonly string[];
  orderColumn: string;
  mapRow: (row: AiSourceRow) => { label: string; detail?: string };
}

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function shortRef(value: unknown): string {
  return text(value).slice(0, 8).toUpperCase();
}

function refLabel(prefix: string, row: AiSourceRow): string {
  const ref = shortRef(row.id);
  return ref ? `${prefix} #${ref}` : prefix;
}

function numberText(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) return raw;
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 4 }).format(numeric);
}

function amountText(amount: unknown, currency: unknown): string {
  const raw = text(amount);
  if (!raw) return "";
  const numeric = Number(raw);
  const value = Number.isFinite(numeric)
    ? new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(numeric)
    : raw;
  const code = text(currency);
  return code ? `${code} ${value}` : value;
}

function dateText(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  const date = new Date(raw.length === 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function dateRangeText(start: unknown, end: unknown): string {
  const from = dateText(start);
  const to = dateText(end);
  if (from && to) return `${from} – ${to}`;
  return from || to;
}

function joinDetail(...parts: Array<string | null | undefined>): string | undefined {
  const clean = parts.map((part) => (part ?? "").trim()).filter(Boolean);
  return clean.length > 0 ? clean.join(" · ") : undefined;
}

function keyedList(value: unknown): string {
  return text(value).replace(/_/g, " ");
}

function objectKeyLeaf(value: unknown): string {
  const key = text(value);
  if (!key) return "";
  const parts = key.split("/");
  return parts[parts.length - 1] ?? key;
}

function dateOnly(parts: Array<string | null | undefined>): string | undefined {
  const value = joinDetail(...parts);
  return value;
}

/**
 * Allowlisted table and search configuration for every source kind accepted by
 * bomi.ai_require_source. Table names, column names and permission codes never come
 * from request input. Row-level security remains authoritative for every query.
 */
export const AI_ANALYSIS_SOURCE_QUERIES: Record<string, AiAnalysisSourceQueryConfig> = {
  "finance:finance_journal": {
    table: "finance_journals",
    permissionCode: "finance.read",
    grantScope: "analysis",
    searchColumns: ["status", "currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(`Journal ${shortRef(row.id) ? `#${shortRef(row.id)}` : ""}`, text(row.status)) ??
        "Journal",
      detail: dateOnly([text(row.currency_code), dateText(row.created_at)]),
    }),
  },
  "finance:finance_invoice": {
    table: "finance_invoices",
    permissionCode: "finance.read",
    grantScope: "analysis",
    searchColumns: ["description", "currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Invoice", row),
      detail: dateOnly([amountText(row.amount, row.currency_code), dateText(row.created_at)]),
    }),
  },
  "finance:finance_payment": {
    table: "finance_payments",
    permissionCode: "finance.read",
    grantScope: "analysis",
    searchColumns: ["description", "currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Payment", row),
      detail: dateOnly([amountText(row.amount, row.currency_code), dateText(row.created_at)]),
    }),
  },
  "finance:finance_budget": {
    table: "finance_budgets",
    permissionCode: "finance.read",
    grantScope: "analysis",
    searchColumns: ["currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(
          `Budget ${amountText(row.amount, row.currency_code)}`.trim(),
          dateRangeText(row.period_start, row.period_end),
        ) ?? refLabel("Budget", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "finance:finance_commitment": {
    table: "finance_commitments",
    permissionCode: "finance.read",
    grantScope: "analysis",
    searchColumns: ["description", "currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Commitment", row),
      detail: dateOnly([amountText(row.amount, row.currency_code), dateText(row.created_at)]),
    }),
  },
  "procurement:procurement_order": {
    table: "procurement_orders",
    permissionCode: "procurement.read",
    grantScope: "analysis",
    searchColumns: ["id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Purchase order", row),
      detail: dateOnly([
        text(row.quantity) ? `Qty ${numberText(row.quantity)}` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "procurement:procurement_requisition": {
    table: "procurement_requisitions",
    permissionCode: "procurement.read",
    grantScope: "analysis",
    searchColumns: ["description", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Requisition", row),
      detail: dateOnly([
        text(row.quantity) ? `Qty ${numberText(row.quantity)}` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "procurement:procurement_receipt": {
    table: "procurement_receipts",
    permissionCode: "procurement.read",
    grantScope: "analysis",
    searchColumns: ["id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Goods receipt", row),
      detail: dateText(row.created_at) || undefined,
    }),
  },
  "inventory:inventory_movement": {
    table: "inventory_movements",
    permissionCode: "inventory.read",
    grantScope: "analysis",
    searchColumns: ["movement_kind", "reason", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(
          `Stock movement ${shortRef(row.id) ? `#${shortRef(row.id)}` : ""}`.trim(),
          keyedList(row.movement_kind),
        ) ?? refLabel("Stock movement", row),
      detail: dateOnly([
        text(row.quantity) ? `Qty ${numberText(row.quantity)}` : "",
        text(row.reason),
        dateText(row.created_at),
      ]),
    }),
  },
  "inventory:inventory_count": {
    table: "inventory_counts",
    permissionCode: "inventory.read",
    grantScope: "analysis",
    searchColumns: ["reason", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(
          `Stock count ${shortRef(row.id) ? `#${shortRef(row.id)}` : ""}`.trim(),
          text(row.counted_quantity) ? `counted ${numberText(row.counted_quantity)}` : "",
        ) ?? refLabel("Stock count", row),
      detail: dateOnly([text(row.reason), dateText(row.created_at)]),
    }),
  },
  "inventory:inventory_item": {
    table: "inventory_items",
    permissionCode: "inventory.read",
    grantScope: "analysis",
    searchColumns: ["name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.name) || refLabel("Inventory item", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "asset:asset": {
    table: "assets",
    permissionCode: "asset.read",
    grantScope: "analysis",
    searchColumns: ["name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.name) || refLabel("Asset", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "food_and_beverage:fb_production_batch": {
    table: "fb_production_batches",
    permissionCode: "food_and_beverage.read",
    grantScope: "analysis",
    searchColumns: ["id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Production batch", row),
      detail: dateOnly([
        text(row.yield_quantity) ? `Yield ${numberText(row.yield_quantity)}` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "food_and_beverage:fb_service_order": {
    table: "fb_service_orders",
    permissionCode: "food_and_beverage.read",
    grantScope: "analysis",
    searchColumns: ["description", "currency_code", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Service order", row),
      detail: dateOnly([amountText(row.amount, row.currency_code), dateText(row.created_at)]),
    }),
  },
  "food_and_beverage:fb_waste_record": {
    table: "fb_waste_records",
    permissionCode: "food_and_beverage.read",
    grantScope: "analysis",
    searchColumns: ["reason", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.reason) ? `Waste · ${text(row.reason)}` : refLabel("Waste record", row),
      detail: dateOnly([
        text(row.quantity) ? `Qty ${numberText(row.quantity)}` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "food_and_beverage:fb_product": {
    table: "fb_products",
    permissionCode: "food_and_beverage.read",
    grantScope: "analysis",
    searchColumns: ["name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.name) || refLabel("F&B product", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "workforce:department": {
    table: "departments",
    permissionCode: "workforce.read",
    grantScope: "analysis",
    searchColumns: ["name", "status", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.name) || refLabel("Department", row),
      detail: dateOnly([text(row.status), dateText(row.created_at)]),
    }),
  },
  "workforce:employment": {
    table: "employments",
    permissionCode: "workforce.read",
    grantScope: "analysis",
    searchColumns: ["status", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Employment", row),
      detail: dateOnly([text(row.status), dateText(row.created_at)]),
    }),
  },
  "workforce:assignment": {
    table: "assignments",
    permissionCode: "workforce.read",
    grantScope: "analysis",
    searchColumns: ["status", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Assignment", row),
      detail: dateOnly([text(row.status), dateText(row.created_at)]),
    }),
  },
  "workflow:workflow_task": {
    table: "workflow_tasks",
    permissionCode: "workflow.read",
    grantScope: "analysis",
    searchColumns: ["title", "status", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.title) || refLabel("Workflow task", row),
      detail: dateOnly([text(row.status), dateText(row.created_at)]),
    }),
  },
  "evidence:evidence_object": {
    table: "evidence_objects",
    permissionCode: "evidence.read",
    grantScope: "analysis",
    searchColumns: ["object_key", "content_type", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: objectKeyLeaf(row.object_key) || refLabel("Evidence file", row),
      detail: dateOnly([text(row.content_type), dateText(row.created_at)]),
    }),
  },
  "audit:audit_event": {
    table: "audit_events",
    permissionCode: "audit.read",
    grantScope: "tenant",
    searchColumns: ["action", "object_type", "id::text"],
    orderColumn: "occurred_at",
    mapRow: (row) => ({
      label:
        joinDetail(text(row.action), keyedList(row.object_type)) || refLabel("Audit event", row),
      detail: dateOnly(["Occurred", dateText(row.occurred_at)]),
    }),
  },
  "reporting:operational_exception": {
    table: "operational_exceptions",
    permissionCode: "reporting.read",
    grantScope: "analysis",
    searchColumns: ["description", "source_module", "source_kind", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.description) || refLabel("Operational exception", row),
      detail: dateOnly([
        keyedList(row.source_module),
        keyedList(row.source_kind),
        dateText(row.created_at),
      ]),
    }),
  },
  "hospitality:hospitality_room": {
    table: "hospitality_rooms",
    permissionCode: "hospitality.read",
    grantScope: "analysis",
    searchColumns: ["room_number", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.room_number) ? `Room ${text(row.room_number)}` : refLabel("Room", row),
      detail: dateOnly([
        text(row.occupancy) ? `Sleeps ${numberText(row.occupancy)}` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "hospitality:hospitality_reservation": {
    table: "hospitality_reservations",
    permissionCode: "hospitality.read",
    grantScope: "analysis",
    searchColumns: ["source_label", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.source_label) || refLabel("Reservation", row),
      detail: dateOnly([
        dateRangeText(row.arrives_on, row.departs_on),
        text(row.guest_count) ? `${numberText(row.guest_count)} guest(s)` : "",
      ]),
    }),
  },
  "hospitality:hospitality_stay": {
    table: "hospitality_stays",
    permissionCode: "hospitality.read",
    grantScope: "analysis",
    searchColumns: ["id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: refLabel("Stay", row),
      detail: dateText(row.created_at) || undefined,
    }),
  },
  "hospitality:hospitality_maintenance": {
    table: "hospitality_maintenance",
    permissionCode: "hospitality.read",
    grantScope: "analysis",
    searchColumns: ["description", "kind", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        text(row.description) ||
        (text(row.kind) ? `Maintenance · ${keyedList(row.kind)}` : refLabel("Maintenance", row)),
      detail: dateOnly([keyedList(row.kind), dateRangeText(row.starts_on, row.ends_on)]),
    }),
  },
  "construction:construction_project": {
    table: "construction_projects",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["project_code", "name", "client_label", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(text(row.project_code) || "Project", text(row.name)) ?? refLabel("Project", row),
      detail: dateOnly([text(row.client_label), dateText(row.created_at)]),
    }),
  },
  "construction:construction_site": {
    table: "construction_sites",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["site_code", "name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: joinDetail(text(row.site_code) || "Site", text(row.name)) ?? refLabel("Site", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "construction:construction_work_package": {
    table: "construction_work_packages",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["code", "name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(text(row.code) || "Work package", text(row.name)) ??
        refLabel("Work package", row),
      detail: dateOnly(["Recorded", dateText(row.created_at)]),
    }),
  },
  "construction:construction_activity": {
    table: "construction_activities",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["code", "name", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: joinDetail(text(row.code) || "Activity", text(row.name)) ?? refLabel("Activity", row),
      detail: dateOnly([keyedList(row.progress_method), dateText(row.created_at)]),
    }),
  },
  "construction:construction_progress_report": {
    table: "construction_progress_reports",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["note", "progress_method", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(
          `Progress report ${shortRef(row.id) ? `#${shortRef(row.id)}` : ""}`.trim(),
          text(row.reported_percentage) ? `${numberText(row.reported_percentage)}%` : "",
        ) ?? refLabel("Progress report", row),
      detail: dateOnly([dateText(row.reported_on), text(row.note)]),
    }),
  },
  "construction:construction_progress_verification": {
    table: "construction_progress_verifications",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["outcome", "note", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label:
        joinDetail(
          "Progress verification",
          keyedList(row.outcome),
          shortRef(row.id) ? `#${shortRef(row.id)}` : "",
        ) ?? refLabel("Progress verification", row),
      detail: dateOnly([
        text(row.verified_percentage) ? `${numberText(row.verified_percentage)}% verified` : "",
        dateText(row.created_at),
      ]),
    }),
  },
  "construction:construction_delay": {
    table: "construction_delays",
    permissionCode: "construction.read",
    grantScope: "analysis",
    searchColumns: ["cause", "responsible_party_label", "mitigation", "id::text"],
    orderColumn: "created_at",
    mapRow: (row) => ({
      label: text(row.cause) ? `Delay · ${text(row.cause)}` : refLabel("Delay", row),
      detail: dateOnly([
        dateText(row.reported_on),
        text(row.duration_days) ? `${numberText(row.duration_days)} day(s)` : "",
      ]),
    }),
  },
};

function permissionRequirement(
  config: AiAnalysisSourceQueryConfig,
  scope: { scopeType: AiAnalysisNodeScopeType; scopeId: string },
): PermissionRequirement {
  return {
    table: grantTableForPermissionCode(config.permissionCode),
    permissionCode: config.permissionCode,
    ...(config.grantScope === "tenant"
      ? { scopeType: "tenant" as const, scopeId: null }
      : { scopeType: scope.scopeType, scopeId: scope.scopeId }),
  };
}

/**
 * The record types the actor can read at this analysis scope. Audit events are
 * tenant-scoped, matching bomi.ai_require_source.
 */
export async function listAvailableAiSourceTypes(
  client: SessionQueryClient,
  scope: { scopeType: AiAnalysisNodeScopeType; scopeId: string },
): Promise<AiAnalysisSourceTypeDefinition[]> {
  const decisions = new Map<string, boolean>();
  const available: AiAnalysisSourceTypeDefinition[] = [];
  for (const type of AI_ANALYSIS_SOURCE_TYPES) {
    const config = AI_ANALYSIS_SOURCE_QUERIES[type.id];
    if (!config) continue;
    const requirement = permissionRequirement(config, scope);
    const key = `${requirement.table}:${requirement.permissionCode}:${requirement.scopeType}:${requirement.scopeId ?? ""}`;
    let allowed = decisions.get(key);
    if (allowed === undefined) {
      allowed = await permissionGranted(client, requirement);
      decisions.set(key, allowed);
    }
    if (allowed) available.push(type);
  }
  return available;
}

export type ListAiSourceRecordsResult =
  | { ok: true; records: AiSourceRecordOption[] }
  | { ok: false; reason: "unknown_source_type" | "permission_denied" };

/**
 * Lists citable source records for one record type. The query uses only allowlisted
 * tables and columns and mirrors bomi.ai_require_source scope rules. RLS remains
 * authoritative and the controller checks ai.record_analysis at the analysis scope.
 */
export async function listAiSourceRecords(
  client: SessionQueryClient,
  request: {
    scopeType: AiAnalysisNodeScopeType;
    scopeId: string;
    sourceModule: string;
    sourceKind: string;
    q?: string;
    limit: number;
  },
): Promise<ListAiSourceRecordsResult> {
  const type = findAiAnalysisSourceType(request.sourceModule, request.sourceKind);
  const config = type ? AI_ANALYSIS_SOURCE_QUERIES[type.id] : undefined;
  if (!type || !config) return { ok: false, reason: "unknown_source_type" };
  if (!(await permissionGranted(client, permissionRequirement(config, request)))) {
    return { ok: false, reason: "permission_denied" };
  }

  const params: unknown[] = [];
  const where: string[] = ["tenant_id = bomi.current_tenant_id()"];
  if (config.grantScope !== "tenant") {
    params.push(request.scopeType);
    where.push(`scope_type = $${params.length}`);
    params.push(request.scopeId);
    where.push(`scope_id = $${params.length}::uuid`);
  }
  const q = request.q?.trim();
  if (q && config.searchColumns.length > 0) {
    params.push(`%${q.replace(/[%_\\]/g, "\\$&")}%`);
    const patternIndex = params.length;
    where.push(
      `(${config.searchColumns
        .map((column) => `${column} ILIKE $${patternIndex} ESCAPE '\\'`)
        .join(" OR ")})`,
    );
  }
  params.push(request.limit);
  const limitIndex = params.length;
  const result = await client.query<AiSourceRow>(
    `SELECT * FROM ${config.table}
     WHERE ${where.join(" AND ")}
     ORDER BY ${config.orderColumn} DESC, id DESC
     LIMIT $${limitIndex}`,
    params,
  );
  const records: AiSourceRecordOption[] = [];
  for (const row of result.rows) {
    const id = text(row.id);
    if (!id) continue;
    const mapped = config.mapRow(row);
    records.push({
      id,
      label: mapped.label,
      ...(mapped.detail ? { detail: mapped.detail } : {}),
    });
  }
  return { ok: true, records };
}
