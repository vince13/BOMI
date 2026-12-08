import type { JsonRecord } from "./records";

export interface EntityOption {
  id: string;
  label: string;
  detail?: string;
}

export function membersToOptions(rows: JsonRecord[]): EntityOption[] {
  return rows.map((row) => ({
    id: String(row.id),
    label: String(row.legal_name ?? row.id),
    detail: row.status ? `Status: ${row.status}` : undefined,
  }));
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