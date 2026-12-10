import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { GrantRevokeButton } from "./GrantRevokeButton";
import { Unavailable } from "./DataPanel";
import { GrantsTableHead, GrantsTableShell } from "./GrantsTable";

export function ModuleGrantsTable({
  result,
  canRevoke,
}: {
  result: ApiResult<JsonRecord[]>;
  canRevoke: boolean;
}) {
  if (!result.ok) return <Unavailable result={result} />;
  if (result.data.length === 0) {
    return <GrantsTableShell empty="No module access grants are visible yet." />;
  }
  return (
    <GrantsTableShell>
      <GrantsTableHead
        columns={["User", "Cross-module route", "Scope", "Status", "Action"]}
      />
      <tbody>
        {result.data.map((row) => {
          const id = String(row.id);
          const active = row.status === "active";
          return (
            <tr
              key={id}
              className="border-b border-[var(--bomi-border)] last:border-0 even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
            >
              <td className="px-3 py-2.5">{String(row.actor_label ?? row.actor_user_account_id)}</td>
              <td className="px-3 py-2.5 font-mono text-xs">
                {String(row.route_label ?? `${row.source_module} → ${row.target_module}`)}
              </td>
              <td className="px-3 py-2.5">{String(row.scope_label ?? row.scope_type)}</td>
              <td className="px-3 py-2.5">{String(row.status)}</td>
              <td className="px-3 py-2.5">
                {active && canRevoke ? (
                  <GrantRevokeButton grantId={id} resource="module" />
                ) : (
                  <span className="text-[var(--bomi-text-muted)]">—</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </GrantsTableShell>
  );
}