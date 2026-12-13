"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice } from "../lib/organisation.server";
import {
  buildScopedRequestFields,
  SCOPE_LEVEL_GUIDE,
  type FormScopeType,
} from "../lib/api-form-scope";
import { permissionAllowedAtTenant } from "../lib/access-grants";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";
import { SearchPick } from "./SearchPick";

export interface PermissionOption {
  id: string;
  code: string;
  name: string;
  description: string;
  dutyScope?: string;
}

function groupLabel(code: string): string {
  const prefix = code.split(".")[0] ?? code;
  const labels: Record<string, string> = {
    access: "Access and administration",
    ai: "Intelligence",
    asset: "Assets",
    construction: "Construction",
    evidence: "Evidence and audit",
    fb: "Food and beverage",
    finance: "Finance",
    hospitality: "Hospitality",
    inventory: "Inventory",
    procurement: "Procurement",
    reporting: "Reporting",
    workflow: "Workflow",
    workforce: "Workforce",
  };
  return labels[prefix] ?? prefix.charAt(0).toUpperCase() + prefix.slice(1).replace(/_/g, " ");
}

export function AccessGrantForm({
  userOptions,
  permissions,
  nodes,
  businessOptions,
  allowTenantScope,
}: {
  userOptions: readonly EntityOption[];
  permissions: readonly PermissionOption[];
  nodes: readonly NodeChoice[];
  businessOptions: readonly EntityOption[];
  allowTenantScope: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const nodeTypes = useMemo(
    () => [...new Set(nodes.map((node) => node.scopeType))] as FormScopeType[],
    [nodes],
  );
  const levelOptions = useMemo<FormScopeType[]>(
    () => [...(allowTenantScope ? (["tenant"] as const) : []), ...nodeTypes],
    [allowTenantScope, nodeTypes],
  );
  const initialLevel: FormScopeType = allowTenantScope ? "tenant" : (nodeTypes[0] ?? "business");
  const [scopeType, setScopeType] = useState<FormScopeType>(initialLevel);
  const [scopeId, setScopeId] = useState(
    nodes.find((node) => node.scopeType === initialLevel)?.id ?? "",
  );
  const [userId, setUserId] = useState("");
  const [anchorBusinessId, setAnchorBusinessId] = useState(businessOptions[0]?.id ?? "");
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);

  const scopedPermissions = useMemo(
    () =>
      scopeType === "tenant"
        ? permissions.filter((permission) => permissionAllowedAtTenant(permission.code))
        : permissions,
    [permissions, scopeType],
  );
  const hiddenAtThisLevel = permissions.length - scopedPermissions.length;
  const needsAnchor = useMemo(
    () =>
      scopeType === "tenant" &&
      permissions.some(
        (permission) =>
          selected.includes(permission.id) && permission.code.startsWith("workforce."),
      ),
    [permissions, scopeType, selected],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return scopedPermissions;
    return scopedPermissions.filter(
      (permission) =>
        permission.code.toLowerCase().includes(needle) ||
        permission.name.toLowerCase().includes(needle) ||
        permission.description.toLowerCase().includes(needle),
    );
  }, [scopedPermissions, query]);

  const groups = useMemo(() => {
    const grouped = new Map<string, PermissionOption[]>();
    for (const permission of visible) {
      const label = groupLabel(permission.code);
      const list = grouped.get(label) ?? [];
      list.push(permission);
      grouped.set(label, list);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  function toggle(permissionId: string) {
    setSelected((current) =>
      current.includes(permissionId)
        ? current.filter((id) => id !== permissionId)
        : [...current, permissionId],
    );
  }

  function selectVisible() {
    setSelected((current) => [...new Set([...current, ...visible.map((p) => p.id)])]);
  }

  function changeLevel(next: FormScopeType) {
    setScopeType(next);
    setScopeId(next === "tenant" ? "" : (nodes.find((node) => node.scopeType === next)?.id ?? ""));
    if (next === "tenant") {
      setSelected((current) =>
        current.filter((id) => {
          const permission = permissions.find((item) => item.id === id);
          return permission ? permissionAllowedAtTenant(permission.code) : false;
        }),
      );
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (!userId) {
      setError("Choose a user account.");
      return;
    }
    const scoped = buildScopedRequestFields(true, scopeType, scopeId, allowTenantScope);
    if (!scoped.ok) {
      setError(scoped.message);
      return;
    }
    if (selected.length === 0) {
      setError("Select at least one permission.");
      return;
    }
    if (needsAnchor && !anchorBusinessId) {
      setError("Choose the business that workforce permissions should attach to.");
      return;
    }
    setBusy(true);
    try {
      const selectedPermissions = permissions.filter((permission) =>
        selected.includes(permission.id),
      );
      const response = await fetch("/api/bomi/organisation/permission-grants", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          actorUserAccountId: userId,
          permissionCodes: selectedPermissions.map((permission) => permission.code),
          scopeType: scoped.fields.scopeType,
          scopeId: scoped.fields.scopeId ?? null,
          anchorBusinessScopeId: needsAnchor ? anchorBusinessId : null,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        inserted?: number;
        skipped?: number;
        message?: string;
      };
      if (!response.ok) {
        setError(body.message ?? "The permissions could not be granted.");
        return;
      }
      const inserted = body.inserted ?? 0;
      const skipped = body.skipped ?? 0;
      const summary = `Granted ${inserted} permission${inserted === 1 ? "" : "s"}.${
        skipped > 0 ? ` ${skipped} already active.` : ""
      }`;
      setMessage(summary);
      setSelected([]);
      toast.success(summary);
      router.refresh();
    } catch {
      setError("The grant request could not be completed. No success is claimed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormCard
      title="Grant permissions"
      description="Assign one or more permissions to a user at an exact scope. Each permission is checked on the server; duplicates are skipped."
    >
      <form onSubmit={submit} className="space-y-4">
        <SearchPick
          label="User account"
          required
          value={userId}
          onChange={setUserId}
          options={[...userOptions]}
          placeholder="Search by name or email..."
          testId="access-grant-user"
        />

        <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
          <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
            Where does this belong?
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="access-grant-level" className="block text-sm font-medium">
                Level
              </label>
              <select
                id="access-grant-level"
                className="bomi-input bomi-focus-ring"
                value={scopeType}
                onChange={(event) => changeLevel(event.target.value as FormScopeType)}
              >
                {levelOptions.map((type) => (
                  <option key={type} value={type}>
                    {SCOPE_LEVEL_GUIDE[type].label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-muted)]">
                {SCOPE_LEVEL_GUIDE[scopeType].summary}
              </p>
            </div>
            {scopeType !== "tenant" ? (
              <div>
                <label htmlFor="access-grant-place" className="block text-sm font-medium">
                  Specific place
                </label>
                <select
                  id="access-grant-place"
                  className="bomi-input bomi-focus-ring"
                  value={scopeId}
                  onChange={(event) => setScopeId(event.target.value)}
                  required
                >
                  <option value="">Choose node</option>
                  {scopedNodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="self-end text-sm text-[var(--bomi-muted)]">
                Tenant-wide grant. No organisational node is required.
              </p>
            )}
          </div>
          {needsAnchor ? (
            <div className="mt-3">
              <label htmlFor="access-grant-anchor" className="block text-sm font-medium">
                Business for workforce permissions
              </label>
              <select
                id="access-grant-anchor"
                className="bomi-input bomi-focus-ring"
                value={anchorBusinessId}
                onChange={(event) => setAnchorBusinessId(event.target.value)}
                required
              >
                <option value="">Choose business</option>
                {businessOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--bomi-muted)]">
                Workforce permissions are stored at a business. Choose the business this person
                belongs to.
              </p>
            </div>
          ) : null}
          <details className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-3 py-2 text-xs">
            <summary className="cursor-pointer font-medium text-[var(--bomi-ink)]">
              What do the levels mean?
            </summary>
            <dl className="mt-2 space-y-2">
              {(Object.keys(SCOPE_LEVEL_GUIDE) as FormScopeType[]).map((type) => (
                <div key={type}>
                  <dt className="font-medium text-[var(--bomi-ink)]">
                    {SCOPE_LEVEL_GUIDE[type].label}
                  </dt>
                  <dd className="text-[var(--bomi-muted)]">{SCOPE_LEVEL_GUIDE[type].summary}</dd>
                </div>
              ))}
            </dl>
          </details>
        </fieldset>

        <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
          <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">Permissions</legend>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search permissions by code, name or meaning..."
              className="bomi-input bomi-focus-ring w-full sm:max-w-sm"
              aria-label="Search permissions"
            />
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
                onClick={() => setSelected([])}
                className="bomi-focus-ring underline"
                disabled={selected.length === 0}
              >
                Clear
              </button>
            </div>
          </div>
          {hiddenAtThisLevel > 0 ? (
            <p className="mt-2 text-xs text-[var(--bomi-muted)]">
              {hiddenAtThisLevel} permission{hiddenAtThisLevel === 1 ? "" : "s"} must be granted at
              a business or lower level. Switch the level to assign them.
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
                      const checked = selected.includes(permission.id);
                      return (
                        <li key={permission.id}>
                          <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-[var(--bomi-surface)]">
                            <input
                              type="checkbox"
                              className="mt-1 h-4 w-4"
                              checked={checked}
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

        {error ? (
          <p
            role="alert"
            data-testid="form-error"
            className="rounded bg-red-50 p-2 text-sm text-red-900"
          >
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" data-testid="form-success" className="rounded bg-green-50 p-2 text-sm">
            {message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy || selected.length === 0 || !userId}
          className="bomi-btn-primary bomi-focus-ring disabled:opacity-50"
        >
          {busy
            ? "Granting..."
            : `Grant ${selected.length} permission${selected.length === 1 ? "" : "s"}`}
        </button>
      </form>
    </FormCard>
  );
}
