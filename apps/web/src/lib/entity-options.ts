import { isActiveStaffMember } from "./workforce-active";
import type { JsonRecord } from "./records";

export interface EntityOption {
  id: string;
  label: string;
  detail?: string;
  /** When true, the option is visible but cannot be chosen (e.g. missing workflow access). */
  disabled?: boolean;
}

export function legalEntitiesToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.legal_name ?? row.name ?? row.id),
    detail: row.status ? `Status: ${row.status}` : undefined,
  }));
}

export function membersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.legal_name ?? row.id),
    detail: row.status ? `Status: ${row.status}` : undefined,
  }));
}

/** Workflow escalation/delegation APIs expect `user_accounts.id`, not workforce member id. */
export function membersToUserAccountOptions(rows: JsonRecord[]): EntityOption[] {
  const options: EntityOption[] = [];
  for (const row of rows) {
    const accountId = row.user_account_id;
    if (accountId == null || String(accountId).trim() === "") continue;
    options.push({
      id: String(accountId),
      label: String(row.legal_name ?? accountId),
      detail: row.status ? `Status: ${row.status}` : undefined,
    });
  }
  return options.sort((a, b) => a.label.localeCompare(b.label));
}

function isActiveAccountStatus(status: unknown): boolean {
  const value = String(status ?? "active").toLowerCase();
  return value === "active";
}

/** Workforce rows with linked logins – excludes archived staff. */
export function activeMembersToUserAccountOptions(rows: JsonRecord[]): EntityOption[] {
  return membersToUserAccountOptions(rows.filter((row) => isActiveAccountStatus(row.status)));
}

export function directoryRowsToUserAccountOptions(rows: JsonRecord[]): EntityOption[] {
  return rows
    .filter((row) => isActiveAccountStatus(row.status))
    .map((account) => ({
      id: String(account.id),
      label: String(account.display_label ?? account.id),
      detail: account.email ? String(account.email) : undefined,
    }));
}

function workforceLinkedAccountIds(memberRows: readonly JsonRecord[]): Map<string, boolean> {
  const hasActive = new Map<string, boolean>();
  for (const row of memberRows) {
    const accountId = row.user_account_id;
    if (accountId == null || String(accountId).trim() === "") continue;
    const id = String(accountId);
    if (isActiveStaffMember(row)) {
      hasActive.set(id, true);
    } else if (!hasActive.has(id)) {
      hasActive.set(id, false);
    }
  }
  return hasActive;
}

/** Drop logins that only have archived workforce rows (still active at tenant otherwise). */
export function filterEligibleOnboardingLoginOptions(
  options: readonly EntityOption[],
  memberRows: readonly JsonRecord[],
): EntityOption[] {
  const linked = workforceLinkedAccountIds(memberRows);
  return options.filter((option) => {
    const workforceActive = linked.get(option.id);
    if (workforceActive === false) return false;
    return true;
  });
}

/** Login pickers (onboarding owner transfer, client admin) – active tenant members only. */
export function mergeActiveUserAccountOptions(
  memberRows: readonly JsonRecord[],
  directoryRows: readonly JsonRecord[],
): EntityOption[] {
  const merged = mergeUserAccountOptions(
    activeMembersToUserAccountOptions([...memberRows]),
    directoryRowsToUserAccountOptions([...directoryRows]),
  );
  return filterEligibleOnboardingLoginOptions(merged, memberRows);
}

export function mergeUserAccountOptions(
  primary: readonly EntityOption[],
  extra: readonly EntityOption[],
): EntityOption[] {
  const byId = new Map<string, EntityOption>();
  for (const option of [...extra, ...primary]) {
    if (!byId.has(option.id)) byId.set(option.id, option);
  }
  return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function tasksToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.title ?? row.id),
    detail: row.status ? String(row.status) : undefined,
  }));
}

export function departmentsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.id),
    detail: row.scope_type ? `${row.scope_type}` : undefined,
  }));
}

export function inventoryItemsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.sku ?? row.id),
    detail: row.sku ? `SKU ${row.sku}` : undefined,
  }));
}

export function genericNameOptions(rows: JsonRecord[], nameKey = "name"): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row[nameKey] ?? row.id),
  }));
}

export function suppliersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.id),
    detail: row.scope_type ? String(row.scope_type) : undefined,
  }));
}

export function requisitionsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.description ?? `Requisition ${String(row.id).slice(0, 8)}`),
    detail: row.quantity != null ? `Qty ${row.quantity}` : undefined,
  }));
}

export function ordersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: `Order ${String(row.id).slice(0, 8)}…`,
    detail: row.quantity != null ? `Qty ${row.quantity}` : undefined,
  }));
}

export function procurementPurchaseOrdersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => {
    const number =
      typeof row.document_number === "string" && row.document_number.trim()
        ? row.document_number.trim()
        : "";
    const supplier =
      typeof row.supplier_name === "string" && row.supplier_name.trim()
        ? row.supplier_name.trim()
        : "Supplier";
    const label = number ? `${number} · ${supplier}` : `${supplier} purchase order`;
    const lines = row.line_count != null ? `${row.line_count} lines` : undefined;
    const status =
      typeof row.fulfillment_status === "string" ? row.fulfillment_status : undefined;
    return {
      id: String(row.id),
      label,
      detail: [status, lines].filter(Boolean).join(" · ") || undefined,
      disabled: status === "fully_received",
    };
  });
}

export function procurementOrdersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => {
    const ref = String(row.reference ?? row.description ?? "").trim();
    return {
      id: String(row.id),
      label: ref || `Purchase order ${String(row.id).slice(0, 8)}…`,
      detail: row.status ? String(row.status) : row.created_at ? String(row.created_at).slice(0, 10) : undefined,
    };
  });
}

export function procurementReceiptsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: `Receipt ${String(row.id).slice(0, 8)}…`,
    detail: row.created_at ? String(row.created_at).slice(0, 10) : undefined,
  }));
}

export function financeInvoicesToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.description ?? `Invoice ${String(row.id).slice(0, 8)}…`),
    detail:
      row.amount != null
        ? `${row.amount}${row.currency_code ? ` ${row.currency_code}` : ""}`
        : undefined,
  }));
}

export function receiptsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: `Receipt ${String(row.id).slice(0, 8)}…`,
    detail: row.created_at ? String(row.created_at).slice(0, 10) : undefined,
  }));
}

export function exceptionsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.description ?? `Exception ${String(row.id).slice(0, 8)}`),
    detail:
      row.source_module && row.source_kind
        ? `${row.source_module}/${row.source_kind}`
        : undefined,
  }));
}

export function locationsToOptions(rows: JsonRecord[]): EntityOption[] {
  return genericNameOptions(rows, "name");
}

export function productsToOptions(rows: JsonRecord[]): EntityOption[] {
  return genericNameOptions(rows, "name");
}

export function menusToOptions(rows: JsonRecord[]): EntityOption[] {
  return genericNameOptions(rows, "name");
}

export function serviceOrdersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.description ?? `Order ${String(row.id).slice(0, 8)}`),
    detail: row.amount != null ? `${row.amount} ${row.currency_code ?? ""}`.trim() : undefined,
  }));
}

export function ledgerAccountsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.name ?? row.code ?? row.id),
    detail: row.code ? String(row.code) : undefined,
  }));
}

export function revisionsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: `Revision ${row.revision_number ?? row.id}`,
    detail: row.submitted_at ? String(row.submitted_at) : undefined,
  }));
}

function draftBusinessFromRevisionContent(content: unknown): { legalName?: string; operatingName?: string } {
  if (!content || typeof content !== "object" || Array.isArray(content)) return {};
  const business = (content as Record<string, unknown>).business;
  if (!business || typeof business !== "object" || Array.isArray(business)) return {};
  return business as { legalName?: string; operatingName?: string };
}

/** Plain dropdown labels for approve / reject / clarify (revision id → readable line). */
export function submittedRevisionsToSelectOptions(
  rows: JsonRecord[],
  submitterLabel: (userAccountId: unknown) => string,
): { value: string; label: string }[] {
  return rows.map((row) => {
    const business = draftBusinessFromRevisionContent(row.content);
    const businessName =
      String(business.operatingName ?? "").trim() ||
      String(business.legalName ?? "").trim();
    const rev = row.revision_number ?? "?";
    const by = submitterLabel(row.submitted_by);
    const parts = [`Revision ${rev}`];
    if (businessName) parts.push(businessName);
    if (by) parts.push(`by ${by}`);
    return {
      value: String(row.id),
      label: parts.join(" · "),
    };
  });
}

export function evidenceToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => {
    const key = String(row.object_key ?? "");
    const leaf = key.includes("/") ? key.split("/").pop() : key;
    return {
      id: String(row.id),
      label: leaf ? leaf : `Evidence ${String(row.id).slice(0, 8)}`,
      detail: row.content_type ? String(row.content_type) : undefined,
    };
  });
}

export function permissionsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.code ?? row.id),
  }));
}

export function journalsToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: `Journal ${String(row.id).slice(0, 8)}…`,
    detail: row.currency_code ? String(row.currency_code) : undefined,
  }));
}

export function invoicesToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.description ?? `Invoice ${String(row.id).slice(0, 8)}`),
    detail:
      row.amount != null ? `${row.amount} ${row.currency_code ?? ""}`.trim() : undefined,
  }));
}