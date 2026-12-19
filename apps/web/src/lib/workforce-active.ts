import type { JsonRecord } from "./records";

/** Structure entities (department, team, position) and staff use `active` / `archived`. */
export function isActiveWorkforceStructure(row: JsonRecord): boolean {
  return String(row.status ?? "active") === "active";
}

export function filterActiveWorkforceStructure<T extends JsonRecord>(rows: readonly T[]): T[] {
  return rows.filter(isActiveWorkforceStructure);
}

export function isActiveEmployment(row: JsonRecord): boolean {
  return String(row.status ?? "active") === "active";
}

export function isActiveStaffMember(row: JsonRecord): boolean {
  return String(row.status ?? "active") === "active";
}