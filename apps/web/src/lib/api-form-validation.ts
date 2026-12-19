import type { Field } from "../components/ApiForm";
import type { FormScopeType } from "./api-form-scope";
import { isApiFormSubmitDisabled } from "./api-form-scope";

export type ScopedNameEntry = {
  value: string;
  scopeType: string;
  scopeId: string;
};

export type UniqueNameRule = {
  field: string;
  existing: readonly ScopedNameEntry[];
};

export function normalizeComparableName(value: string): string {
  return value.trim().toLowerCase();
}

export function isDuplicateScopedName(
  value: string,
  scopeType: FormScopeType,
  scopeId: string,
  existing: readonly ScopedNameEntry[],
): boolean {
  const needle = normalizeComparableName(value);
  if (!needle) return false;
  if (scopeType === "tenant") return false;
  return existing.some(
    (row) =>
      normalizeComparableName(row.value) === needle &&
      row.scopeType === scopeType &&
      row.scopeId === scopeId,
  );
}

export function fieldValuesFromDefaults(fields: readonly Field[]): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => [field.name, field.defaultValue ?? ""]),
  ) as Record<string, string>;
}

export function computeApiFormCanSubmit(options: {
  loading: boolean;
  scope: boolean;
  scopeType: FormScopeType;
  scopeId: string;
  nodeCount: number;
  allowTenantScope: boolean;
  fields: readonly Field[];
  fieldValues: Record<string, string>;
  uniqueNames?: readonly UniqueNameRule[];
}): boolean {
  if (
    isApiFormSubmitDisabled({
      loading: options.loading,
      scope: options.scope,
      scopeType: options.scopeType,
      scopeId: options.scopeId,
      nodeCount: options.nodeCount,
      allowTenantScope: options.allowTenantScope,
    })
  ) {
    return false;
  }

  for (const field of options.fields) {
    if (!field.required) continue;
    const value = options.fieldValues[field.name] ?? "";
    if (!String(value).trim()) return false;
  }

  for (const rule of options.uniqueNames ?? []) {
    const value = options.fieldValues[rule.field] ?? "";
    if (
      isDuplicateScopedName(value, options.scopeType, options.scopeId, rule.existing)
    ) {
      return false;
    }
  }

  return true;
}

export function duplicateNameMessage(
  fieldLabel: string,
  scopeType: FormScopeType,
  scopeId: string,
  existing: readonly ScopedNameEntry[],
  value: string,
): string | null {
  if (!isDuplicateScopedName(value, scopeType, scopeId, existing)) return null;
  return `${fieldLabel} already exists at this level and place. Choose a different name.`;
}