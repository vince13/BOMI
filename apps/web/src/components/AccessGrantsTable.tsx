"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { groupAccessGrants } from "../lib/access-grants";
import { GrantRevokeButton } from "./GrantRevokeButton";
import { Unavailable } from "./DataPanel";
import { GrantsTableHead, GrantsTableShell } from "./GrantsTable";

export function AccessGrantsTable({
  result,
  canRevoke,
  positionByUser = {},
  roleByUser = {},
  revokeResource = "access",
  emptyMessage = "No access permission grants are visible yet. Grant one below.",
}: {
  result: ApiResult<JsonRecord[]>;
  canRevoke: boolean;
  positionByUser?: Record<string, string>;
  roleByUser?: Record<string, string>;
  revokeResource?: "access" | "module-permission";
  emptyMessage?: string;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const data = result.ok ? result.data : [];
  const groups = useMemo(() => groupAccessGrants(data), [data]);

  if (!result.ok) return <Unavailable result={result} />;
  if (data.length === 0) {
    return (
      <GrantsTableShell empty={emptyMessage} />
    );
  }

  function toggle(actorId: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(actorId)) next.delete(actorId);
      else next.add(actorId);
      return next;
    });
  }

  return (
    <GrantsTableShell>
      <GrantsTableHead columns={["User", "Permission", "Scope", "Status", "Action"]} />
      {groups.map((group) => {
        const open = expanded.has(group.actorId);
        const status =
          group.activeCount === group.rows.length
            ? "Active"
            : group.activeCount === 0
              ? "Revoked"
              : `${group.activeCount} of ${group.rows.length} active`;
        const credentials = `${group.rows.length} credential${group.rows.length === 1 ? "" : "s"}`;
        const scopes = `${group.scopeCount} scope${group.scopeCount === 1 ? "" : "s"}`;
        return (
          <tbody
            key={group.actorId}
            className="border-b border-[var(--bomi-border)] last:border-0"
            data-testid="access-grant-group"
          >
            <tr className="align-top even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]">
              <td className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggle(group.actorId)}
                  aria-expanded={open}
                  aria-label={`${open ? "Hide" : "Show"} credentials for ${group.label}`}
                  className="bomi-focus-ring flex w-full items-start gap-2 rounded text-left"
                >
                  <span aria-hidden className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                    {open ? "▾" : "▸"}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-[var(--bomi-ink)]">{group.label}</span>
                    <span className="block break-all text-xs text-[var(--bomi-text-muted)]">
                      {group.email ?? (
                        <>
                          No login email — complete invite or{" "}
                          <Link
                            href="/management/people#link-login"
                            className="font-medium text-[var(--bomi-copper)] underline-offset-2 hover:underline"
                          >
                            link on People
                          </Link>
                        </>
                      )}
                    </span>
                    {positionByUser[group.actorId] ? (
                      <span className="block text-xs text-[var(--bomi-text-muted)]">
                        {positionByUser[group.actorId]}
                      </span>
                    ) : null}
                    {roleByUser[group.actorId] ? (
                      <span className="block text-xs text-[var(--bomi-text-muted)]">
                        Role: {roleByUser[group.actorId]}
                      </span>
                    ) : null}
                  </span>
                </button>
              </td>
              <td className="px-3 py-2.5">{credentials}</td>
              <td className="px-3 py-2.5">{scopes}</td>
              <td className="px-3 py-2.5">{status}</td>
              <td className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggle(group.actorId)}
                  aria-expanded={open}
                  className="bomi-focus-ring text-xs font-medium text-[var(--bomi-copper)] underline"
                >
                  {open ? "Hide" : "Show"}
                </button>
              </td>
            </tr>
            {open
              ? group.rows.map((row) => {
                  const id = String(row.id);
                  const active = row.status === "active";
                  const ineligible = row.ineligible === true;
                  const canRevokeRow =
                    row.can_revoke === undefined ? canRevoke : row.can_revoke === true;
                  return (
                    <tr
                      key={id}
                      className="bg-[color-mix(in_srgb,var(--bomi-paper)_45%,var(--bomi-surface-raised))]"
                    >
                      <td className="px-3 py-2 pl-9 text-xs text-[var(--bomi-text-muted)]">
                        Credential
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">
                        {String(row.permission_code ?? row.permission_id)}
                      </td>
                      <td className="px-3 py-2">{String(row.scope_label ?? row.scope_type)}</td>
                      <td className="px-3 py-2">
                        {String(row.status)}
                        {ineligible ? (
                          <span
                            className="ml-2 inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                            data-testid="grant-ineligible-badge"
                          >
                            ineligible — activity withdrawn
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        {active && canRevokeRow ? (
                          <GrantRevokeButton grantId={id} resource={revokeResource} />
                        ) : (
                          <span className="text-[var(--bomi-text-muted)]">–</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              : null}
          </tbody>
        );
      })}
    </GrantsTableShell>
  );
}
