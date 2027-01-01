"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice } from "../lib/organisation.server";
import {
  buildScopedRequestFields,
  SCOPE_LEVEL_GUIDE,
  type FormScopeType,
} from "../lib/api-form-scope";
import { ScopeLevelGuideDetails } from "./ScopeLevelGuideDetails";
import { permissionAllowedAtTenant } from "../lib/access-grants";
import { useToast } from "./ToastProvider";
import { FormCard } from "./FormCard";
import { PermissionPicker, type PermissionOption } from "./PermissionPicker";
import { SearchPick } from "./SearchPick";
import {
  activeModulesForScope,
  permissionEligibleForBusinessActivities,
} from "../lib/module-eligibility";

export function AccessGrantForm({
  userOptions,
  permissions,
  nodes,
  businessOptions,
  allowTenantScope,
  moduleActivations = [],
}: {
  userOptions: readonly EntityOption[];
  permissions: readonly PermissionOption[];
  nodes: readonly NodeChoice[];
  businessOptions: readonly EntityOption[];
  allowTenantScope: boolean;
  moduleActivations?: readonly {
    scope_type?: unknown;
    scope_id?: unknown;
    module_code?: unknown;
    status?: unknown;
  }[];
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [existingCodes, setExistingCodes] = useState<readonly string[]>([]);
  const [existingLoading, setExistingLoading] = useState(false);
  const [existingError, setExistingError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setExistingError("");
    setExistingCodes([]);
    if (!userId || (scopeType !== "tenant" && !scopeId)) {
      setExistingLoading(false);
      return;
    }
    const params = new URLSearchParams({
      actorUserAccountId: userId,
      scopeType,
    });
    if (scopeType !== "tenant") params.set("scopeId", scopeId);
    setExistingLoading(true);
    fetch(`/api/bomi/organisation/directory/effective-permissions?${params.toString()}`, {
      credentials: "same-origin",
    })
      .then(async (response) => {
        const body = (await response.json().catch(() => [])) as
          Array<{ code?: string }> | { message?: string };
        if (!response.ok) {
          if (!cancelled) {
            setExistingError(
              "message" in body && body.message
                ? body.message
                : "Existing grants could not be loaded; the server will still skip duplicates.",
            );
          }
          return;
        }
        if (cancelled || !Array.isArray(body)) return;
        const codes = body
          .map((row) => (typeof row.code === "string" ? row.code : ""))
          .filter(Boolean);
        setExistingCodes(codes);
        setSelected((current) =>
          current.filter((id) => {
            const permission = permissions.find((item) => item.id === id);
            return permission ? !codes.includes(permission.code) : false;
          }),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setExistingError(
            "Existing grants could not be loaded; the server will still skip duplicates.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setExistingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, scopeType, scopeId, permissions]);

  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);
  const selectedNode = scopedNodes.find((node) => node.id === scopeId);
  const owningBusinessId =
    scopeType === "business"
      ? scopeId
      : (selectedNode?.businessId ?? null);
  const permissionsForPicker = useMemo(() => {
    if (scopeType === "tenant" || !scopeId) {
      if (scopeType === "tenant") {
        const active = activeModulesForScope(moduleActivations, "tenant", null);
        return permissions.filter((permission) =>
          permissionEligibleForBusinessActivities(permission.code, active, permission.dutyScope),
        );
      }
      return permissions;
    }
    const active = activeModulesForScope(
      moduleActivations,
      scopeType,
      scopeId,
      owningBusinessId,
    );
    return permissions.filter((permission) =>
      permissionEligibleForBusinessActivities(permission.code, active, permission.dutyScope),
    );
  }, [moduleActivations, owningBusinessId, permissions, scopeId, scopeType]);
  const needsAnchor = useMemo(
    () =>
      scopeType === "tenant" &&
      permissions.some(
        (permission) =>
          selected.includes(permission.id) && permission.code.startsWith("workforce."),
      ),
    [permissions, scopeType, selected],
  );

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
          <ScopeLevelGuideDetails activeScopeType={scopeType} className="mt-3" />
        </fieldset>

        <PermissionPicker
          permissions={permissionsForPicker}
          selected={selected}
          onChange={setSelected}
          scopeType={scopeType}
          alreadyGranted={existingCodes}
        />
        {existingLoading ? (
          <p className="text-xs text-[var(--bomi-text-muted)]">Checking existing grants…</p>
        ) : null}
        {existingError ? <p className="text-xs text-[var(--bomi-warn)]">{existingError}</p> : null}
        {!existingLoading && !existingError && existingCodes.length > 0 ? (
          <p className="text-xs text-[var(--bomi-text-muted)]">
            {existingCodes.length} permission{existingCodes.length === 1 ? " is" : "s are"} already
            granted at this scope and disabled below.
          </p>
        ) : null}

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
