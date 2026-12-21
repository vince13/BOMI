"use client";

import { useId, useMemo, useState } from "react";
import { permissionAllowedAtTenant } from "../lib/access-grants";
import type { FormScopeType } from "../lib/api-form-scope";

export interface PermissionOption {
  id: string;
  code: string;
  name: string;
  description: string;
  dutyScope?: string;
  grantable?: boolean;
}

export function permissionGroupLabel(code: string): string {
  const prefix = code.split(".")[0] ?? code;
  const labels: Record<string, string> = {
    access: "Access and administration",
    ai: "Intelligence",
    asset: "Assets",
    construction: "Construction",
    commerce: "Commerce and storefront",
    evidence: "Evidence and audit",
    fb: "Food and beverage",
    food_and_beverage: "Food and beverage",
    finance: "Finance",
    hospitality: "Hospitality",
    inventory: "Inventory",
    procurement: "Procurement",
    reporting: "Reporting",
    shared: "Shared authority",
    workflow: "Workflow",
    workforce: "Workforce",
    recruitment: "Recruitment",
  };
  return labels[prefix] ?? prefix.charAt(0).toUpperCase() + prefix.slice(1).replace(/_/g, " ");
}

export function PermissionPicker({
  permissions,
  selected,
  onChange,
  scopeType,
  searchable = true,
  alreadyGranted = [],
  legend = "Permissions",
}: {
  permissions: readonly PermissionOption[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  scopeType: FormScopeType;
  searchable?: boolean;
  alreadyGranted?: readonly string[];
  legend?: string;
}) {
  const grantedCodes = new Set(alreadyGranted);
  const searchId = useId();
  const [query, setQuery] = useState("");

  const assignable = useMemo(
    () => permissions.filter((permission) => permission.grantable !== false),
    [permissions],
  );
  const nonGrantable = permissions.length - assignable.length;
  const scoped = useMemo(
    () =>
      scopeType === "tenant"
        ? assignable.filter((permission) => permissionAllowedAtTenant(permission.code))
        : assignable,
    [assignable, scopeType],
  );
  const hiddenAtThisLevel = assignable.length - scoped.length;
  const commerceAssignableCount = useMemo(
    () => assignable.filter((permission) => permission.code.startsWith("commerce.")).length,
    [assignable],
  );
  const commerceHiddenAtTenant =
    scopeType === "tenant" ? commerceAssignableCount : 0;
  const commerceNotGrantableCount = useMemo(
    () => permissions.filter((p) => p.code.startsWith("commerce.") && p.grantable === false).length,
    [permissions],
  );
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return scoped;
    return scoped.filter(
      (permission) =>
        permission.code.toLowerCase().includes(needle) ||
        permission.name.toLowerCase().includes(needle) ||
        permission.description.toLowerCase().includes(needle),
    );
  }, [scoped, query]);

  const groups = useMemo(() => {
    const grouped = new Map<string, PermissionOption[]>();
    for (const permission of visible) {
      const label = permissionGroupLabel(permission.code);
      const list = grouped.get(label) ?? [];
      list.push(permission);
      grouped.set(label, list);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  function toggle(permissionId: string) {
    const permission = permissions.find((item) => item.id === permissionId);
    if (permission && grantedCodes.has(permission.code)) return;
    onChange(
      selected.includes(permissionId)
        ? selected.filter((id) => id !== permissionId)
        : [...selected, permissionId],
    );
  }

  function selectVisible() {
    onChange([
      ...new Set([
        ...selected,
        ...visible.filter((permission) => !grantedCodes.has(permission.code)).map((p) => p.id),
      ]),
    ]);
  }

  return (
    <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
      <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">{legend}</legend>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {searchable ? (
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search permissions by code, name or meaning..."
            className="bomi-input bomi-focus-ring w-full sm:max-w-sm"
            aria-label="Search permissions"
          />
        ) : null}
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[var(--bomi-text-muted)]">{selected.length} selected</span>
          <button
            type="button"
            onClick={selectVisible}
            className="bomi-focus-ring underline"
            disabled={visible.length === 0}
          >
            Select visible
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="bomi-focus-ring underline"
            disabled={selected.length === 0}
          >
            Clear
          </button>
        </div>
      </div>
      {commerceHiddenAtTenant > 0 ? (
        <p className="mt-2 text-sm text-[var(--bomi-ink)]">
          <strong>Commerce / storefront:</strong> {commerceHiddenAtTenant} permission
          {commerceHiddenAtTenant === 1 ? "" : "s"} (for example{" "}
          <code className="text-xs">commerce.storefront.write</code>) only appear when{" "}
          <strong>Level</strong> is <strong>Business</strong>, not tenant-wide. Choose the business
          that owns the storefront, then search &quot;commerce&quot;.
        </p>
      ) : null}
      {hiddenAtThisLevel > 0 && commerceHiddenAtTenant < hiddenAtThisLevel ? (
        <p className="mt-2 text-xs text-[var(--bomi-muted)]">
          {hiddenAtThisLevel - commerceHiddenAtTenant} other permission
          {hiddenAtThisLevel - commerceHiddenAtTenant === 1 ? "" : "s"} must be granted at a
          business or lower level. Switch the level to assign them.
        </p>
      ) : null}
      {commerceNotGrantableCount > 0 ? (
        <p className="mt-2 text-sm text-[#7a4a12]">
          This API marks {commerceNotGrantableCount} commerce permission
          {commerceNotGrantableCount === 1 ? "" : "s"} as not assignable here — the running API
          binary is missing <code className="text-xs">commerce.*</code> →{" "}
          <code className="text-xs">commerce_permission_grants</code> routing. Trigger a full API
          image rebuild on Render (not only the Vercel web deploy), then confirm{" "}
          <code className="text-xs">GET /health/grant-routing</code> reports{" "}
          <code className="text-xs">commerce_storefront_write_grantable: true</code> before
          refreshing this page.
        </p>
      ) : null}
      {nonGrantable > 0 ? (
        <p className="mt-2 text-xs text-[var(--bomi-muted)]">
          {nonGrantable} shared authority dut{nonGrantable === 1 ? "y is" : "ies are"} recorded in
          the catalogue but cannot be assigned as module grants.
        </p>
      ) : null}
      <div className="mt-3 max-h-80 overflow-y-auto rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]">
        {groups.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-[var(--bomi-text-muted)]">
            No permissions match that search.
          </p>
        ) : (
          groups.map(([label, items]) => (
            <div key={label} className="border-b border-[var(--bomi-border)] last:border-0">
              <p className="bg-[color-mix(in_srgb,var(--bomi-paper)_45%,var(--bomi-surface-raised))] px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                {label}
              </p>
              <ul>
                {items.map((permission) => {
                  const already = grantedCodes.has(permission.code);
                  const checked = already || selected.includes(permission.id);
                  return (
                    <li key={permission.id}>
                      <label
                        className={`flex items-start gap-3 px-3 py-2 ${
                          already
                            ? "cursor-not-allowed bg-[color-mix(in_srgb,var(--bomi-paper)_45%,var(--bomi-surface-raised))] opacity-70"
                            : "cursor-pointer hover:bg-[var(--bomi-surface)]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4"
                          checked={checked}
                          disabled={already}
                          onChange={() => toggle(permission.id)}
                        />
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-mono text-xs text-[var(--bomi-text-muted)]">
                              {permission.code}
                            </span>
                            <span className="text-sm font-medium text-[var(--bomi-ink)]">
                              {permission.name}
                            </span>
                            {already ? (
                              <span className="rounded-full border border-[var(--bomi-border)] px-2 py-0.5 text-[0.65rem] font-medium uppercase tracking-wide text-[var(--bomi-text-muted)]">
                                Already granted
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                            {permission.description}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </div>
    </fieldset>
  );
}
