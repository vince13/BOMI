"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice } from "../lib/organisation.server";
import { EntityPicker } from "./EntityPicker";

export function WorkflowDelegationForm({
  endpoint,
  nodes,
  memberOptions,
  permissionOptions,
}: {
  endpoint: string;
  nodes: readonly NodeChoice[];
  memberOptions: readonly EntityOption[];
  permissionOptions: readonly EntityOption[];
}) {
  const router = useRouter();
  const [scopeType, setScopeType] = useState<NodeChoice["scopeType"]>(nodes[0]?.scopeType ?? "business");
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const scoped = nodes.filter((n) => n.scopeType === scopeType);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const body = {
      delegateUserAccountId: data.get("delegateUserAccountId"),
      permissionId: data.get("permissionId"),
      scopeType,
      scopeId,
      status: data.get("status") ?? "active",
    };
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(friendlyDelegationError(result.message));
        return;
      }
      router.refresh();
    } catch {
      setError("Delegation service is unavailable.");
    } finally {
      setLoading(false);
    }
  }

  const ready =
    memberOptions.length > 0 && permissionOptions.length > 0 && scoped.length > 0 && scopeId;

  return (
    <section className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
      <h2 className="text-lg font-semibold">Delegate workflow permission</h2>
      <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
        Grants another staff member a workflow permission at an exact organisational node. Requires
        `workflow.delegate` at that scope on the server.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <fieldset className="grid gap-3 rounded border p-3 sm:grid-cols-2">
          <legend className="px-1 text-sm font-medium">Scope</legend>
          <label className="block text-sm">
            Scope type
            <select
              value={scopeType}
              onChange={(e) => {
                const next = e.target.value as NodeChoice["scopeType"];
                setScopeType(next);
                setScopeId(nodes.find((n) => n.scopeType === next)?.id ?? "");
              }}
              className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-2 py-2"
            >
              {[...new Set(nodes.map((n) => n.scopeType))].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Scope node
            <select
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-2 py-2"
            >
              {scoped.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        {memberOptions.length > 0 ? (
          <EntityPicker
            id="workflow-delegate-user"
            name="delegateUserAccountId"
            label="Delegate (login account)"
            required
            options={memberOptions}
            help="Must be a staff member with a linked login (see People & team)."
          />
        ) : (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            No staff with linked logins are visible. Link accounts on People &amp; team first.
          </p>
        )}
        {permissionOptions.length > 0 ? (
          <EntityPicker
            id="workflow-delegate-permission"
            name="permissionId"
            label="Workflow permission"
            required
            options={permissionOptions}
            help="Only workflow.* permissions are listed."
          />
        ) : (
          <p className="text-sm text-[var(--bomi-text-muted)]">
            Workflow permission catalogue is unavailable.
          </p>
        )}
        <label className="block text-sm font-medium">
          Status
          <select
            name="status"
            defaultValue="active"
            className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-2 py-2"
          >
            <option value="active">active</option>
            <option value="revoked">revoked</option>
          </select>
        </label>
        {error ? (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-900">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={loading || !ready}
          className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {loading ? "Saving…" : "Record delegation"}
        </button>
      </form>
    </section>
  );
}

function friendlyDelegationError(message: string | undefined): string {
  if (message === "Request is not valid for the current records.") {
    return "Choose a delegate with an active tenant login, a workflow permission from the list, and a scope where you may delegate.";
  }
  if (message === "Permission is not granted.") {
    return "You do not have workflow.delegate at the selected scope.";
  }
  return message ?? "Delegation was refused.";
}