import type { EffectivePermission, NodeChoice } from "./organisation.server";
import type { JsonRecord } from "./records";

/**
 * Plain-language helpers for the AI governance panels: provider connection
 * checks, default models, usage budgets, analysis schedules and the
 * human-approved bridge from reviewed findings into ordinary workflow tasks.
 * No helper in this file reads or formats provider credentials.
 */

export const AI_GOVERNANCE_PERMISSION_CODES = [
  "ai.read",
  "ai.manage_providers",
  "ai.run_task",
  "ai.review_output",
  "ai.test_providers",
  "ai.manage_budgets",
  "ai.manage_schedules",
  "ai.submit_workflow",
  "ai.view_usage",
  "ai.register_model",
  "ai.record_analysis",
] as const;

export const BUDGET_ENFORCEMENT_OPTIONS = [
  {
    value: "monitor",
    label: "Monitor only",
    description: "Show spending against the budget and warn, but still allow new analysis runs.",
  },
  {
    value: "block_new_runs",
    label: "Block new analysis runs",
    description:
      "Stop new AI analysis runs at this level once this month's estimated cost reaches the limit. Existing work and business records are not changed.",
  },
] as const;

export const SCHEDULE_CADENCE_OPTIONS = [
  { value: "daily", label: "Every day", description: "Queues one analysis each day." },
  { value: "weekly", label: "Every week", description: "Queues one analysis every seven days." },
  {
    value: "monthly",
    label: "Every month",
    description: "Queues one analysis on the same day each month.",
  },
] as const;

export function governanceInfrastructureUnavailableMessage(code: string): string | null {
  if (code === "database_schema_not_provisioned") {
    return "Required database tables or functions are missing. Apply the migrations named in the panel message (0085/0086 for purchase orders, 0075/0076 for AI governance).";
  }
  if (code === "ai_governance_not_provisioned") {
    return "AI governance tables are not provisioned on this database yet. An operator must apply migrations 0075, 0076 and policy 039 (see docs/implementation/ai-platform-governance/11-deployment-rollback-and-activation.md). Until then, provider connections and task runs from migration 0074 may still work, but checks, budgets, schedules and usage summaries cannot load.";
  }
  if (code === "database_session_failed") {
    return "The server could not complete a database request for this panel. If provider connections work but governance panels do not, the governance migration may be missing. Otherwise retry shortly or check API logs.";
  }
  return null;
}

export function budgetEnforcementLabel(value: unknown): string {
  const key = String(value ?? "");
  return BUDGET_ENFORCEMENT_OPTIONS.find((option) => option.value === key)?.label ?? "Monitor only";
}

export function budgetStatusLabel(value: unknown): string {
  return String(value ?? "") === "archived" ? "Archived" : "Active";
}

export function cadenceLabel(value: unknown): string {
  const key = String(value ?? "");
  return SCHEDULE_CADENCE_OPTIONS.find((option) => option.value === key)?.label ?? "Custom";
}

export function scheduleStatusLabel(value: unknown): string {
  return String(value ?? "") === "paused" ? "Paused" : "Active";
}

const TEST_ERROR_LABELS: Record<string, string> = {
  provider_credential_missing: "The saved credential is missing or unavailable.",
  provider_model_not_allowed: "The model is not on the connection's allowlist.",
  provider_adapter_unavailable: "This provider type is not available on the server.",
  provider_request_invalid: "The provider rejected the synthetic test request.",
  provider_network_error: "The provider could not be reached.",
  provider_timeout: "The provider did not answer before the test timed out.",
  provider_cancelled: "The test was cancelled.",
  provider_response_too_large: "The provider response was larger than allowed.",
  provider_rate_limited: "The provider rate-limited the test. Try again later.",
  provider_unavailable: "The provider reported that it is unavailable.",
  provider_auth_failed: "The provider rejected the credential. Rotate the API key and test again.",
  provider_request_rejected: "The provider rejected the request. Check the endpoint and model.",
  provider_response_invalid: "The provider returned an unexpected response shape.",
  provider_usage_invalid: "The provider returned invalid usage information.",
  endpoint_invalid: "The endpoint address is not valid.",
  endpoint_host_not_allowed: "The endpoint host is not allowed for this connection.",
  endpoint_host_not_allowlisted: "The endpoint host is not on the connection allowlist.",
  endpoint_private_address_blocked: "The endpoint resolves to a blocked private address.",
  endpoint_private_network_not_allowed: "Private network access is disabled for this connection.",
  endpoint_resolution_failed: "The endpoint host could not be resolved.",
  endpoint_resolved_address_blocked: "The endpoint resolves to a blocked address.",
  credential_unavailable: "The saved credential could not be read.",
  provider_test_failed: "The test failed for an unspecified reason.",
};

export function providerTestErrorLabel(value: unknown): string {
  if (!value) return "";
  const key = String(value);
  return TEST_ERROR_LABELS[key] ?? "The test failed. Review the connection settings.";
}

export function budgetPercentUsed(limit: unknown, spent: unknown): number {
  const limitNumber = Number(limit ?? 0);
  const spentNumber = Number(spent ?? 0);
  if (!Number.isFinite(limitNumber) || limitNumber <= 0) return spentNumber > 0 ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round((spentNumber / limitNumber) * 100)));
}

/** Client-safe exact-node permission check matching the server helper. */
export function holdsPermission(
  permissions: readonly Pick<EffectivePermission, "code" | "scope_type" | "scope_id">[],
  code: string,
  node: NodeChoice,
): boolean {
  return permissions.some(
    (permission) =>
      permission.code === code &&
      permission.scope_type === node.scopeType &&
      permission.scope_id === node.id,
  );
}

export function intersectNodes(
  left: readonly NodeChoice[],
  right: readonly NodeChoice[],
): NodeChoice[] {
  const allowed = new Set(right.map((node) => `${node.scopeType}:${node.id}`));
  return left.filter((node) => allowed.has(`${node.scopeType}:${node.id}`));
}

export function activeModelOptionLabel(row: JsonRecord): string {
  const display = String(row.display_name ?? row.model_key ?? "Unnamed model");
  const key = String(row.model_key ?? "");
  const connection = String(row.connection_name ?? "");
  return [display, key ? `(${key})` : "", connection ? `· ${connection}` : ""]
    .filter(Boolean)
    .join(" ");
}

export function scheduleParametersText(parameters: unknown): string {
  if (typeof parameters !== "object" || parameters === null) return "Standard window";
  const record = parameters as Record<string, unknown>;
  const period = Number(record.periodDays ?? 0);
  const maxRecords = Number(record.maxRecords ?? 0);
  const focus = typeof record.focus === "string" ? record.focus.trim() : "";
  const parts: string[] = [];
  if (period > 0) parts.push(`Last ${period} days`);
  if (maxRecords > 0) parts.push(`Up to ${maxRecords} records`);
  if (focus) parts.push(`Focus: ${focus}`);
  return parts.length > 0 ? parts.join(" · ") : "Standard window";
}

export const AI_TASK_MODULE_PERMISSION_CODES: Record<
  "inventory" | "product_performance" | "procurement" | "operations" | "finance",
  readonly string[]
> = {
  inventory: ["inventory.read"],
  product_performance: ["commerce.catalogue.read", "commerce.order.read"],
  procurement: ["procurement.read"],
  operations: ["reporting.read"],
  finance: ["finance.read"],
};

export interface ModuleIntelligenceTask {
  taskKey: "inventory" | "product_performance" | "procurement" | "operations" | "finance";
  title: string;
  summary: string;
}

export interface ModuleIntelligenceConfig {
  moduleKey: string;
  label: string;
  summary: string;
  tasks: readonly ModuleIntelligenceTask[];
}

/**
 * Context manifests for module entry points. These describe what each module
 * can ask the shared intelligence platform; they never register a separate
 * provider, queue, credential store or execution path.
 */
export const MODULE_INTELLIGENCE_CONFIGS: Record<string, ModuleIntelligenceConfig> = {
  inventory: {
    moduleKey: "inventory",
    label: "Inventory",
    summary:
      "Ask the shared intelligence platform to review stock items, movements and count variances. Findings are advice only and never adjust stock.",
    tasks: [
      {
        taskKey: "inventory",
        title: "Inventory position review",
        summary: "Summarise stock items, locations, recent movements and count variances.",
      },
    ],
  },
  commerce: {
    moduleKey: "commerce",
    label: "Commerce",
    summary:
      "Review catalogue and recent order activity without customer contact details. Findings are advice only and never change prices, orders or payments.",
    tasks: [
      {
        taskKey: "product_performance",
        title: "Product performance review",
        summary: "Review product catalogue, variants, prices and recent orders.",
      },
    ],
  },
  procurement: {
    moduleKey: "procurement",
    label: "Procurement",
    summary:
      "Review requisitions, purchase orders, receipts and invoice matches. Findings are advice only and never create, approve or receive orders.",
    tasks: [
      {
        taskKey: "procurement",
        title: "Procurement pipeline review",
        summary: "Summarise open requisitions, orders, receipts and matching exceptions.",
      },
    ],
  },
  operations: {
    moduleKey: "operations",
    label: "Operations",
    summary:
      "Review scoped operational exceptions and reporting summaries. Findings are advice only and never resolve or change the underlying records.",
    tasks: [
      {
        taskKey: "operations",
        title: "Operational exceptions review",
        summary: "Explain open operational exceptions and missing workflow activity.",
      },
    ],
  },
  finance: {
    moduleKey: "finance",
    label: "Finance",
    summary:
      "Review scoped ledger, journal, invoice, payment, budget and commitment records. Findings are advice only and never post journals or move money.",
    tasks: [
      {
        taskKey: "finance",
        title: "Finance control review",
        summary:
          "Review postings, invoices, payments, budgets and commitments for control questions.",
      },
    ],
  },
};
