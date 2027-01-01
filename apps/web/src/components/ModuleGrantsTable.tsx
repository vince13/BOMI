import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { GrantRevokeButton } from "./GrantRevokeButton";
import { Unavailable } from "./DataPanel";
import { GrantsTableHead, GrantsTableShell } from "./GrantsTable";

export function ModuleGrantsTable({
  result,
  canRevoke,
  emptyDetail,
}: {
  result: ApiResult<JsonRecord[]>;
  canRevoke: boolean;
  /** Replaces the default empty line when the table has zero rows. */
  emptyDetail?: string;
}) {
  if (!result.ok) return <Unavailable result={result} />;
  if (result.data.length === 0) {
    return (
      <GrantsTableShell
        empty={
          emptyDetail ??
          "No module access grants are visible yet. Cross-module grants are separate from normal permission grants above."
        }
      />
    );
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
          const ineligible = row.ineligible === true;
          const canRevokeRow =
            row.can_revoke === undefined ? canRevoke : row.can_revoke === true;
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
              <td className="px-3 py-2.5">
                {String(row.status)}
                {ineligible ? (
                  <span
                    className="ml-2 inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                    data-testid="grant-ineligible-badge"
                  >
                    ineligible — module withdrawn
                  </span>
                ) : null}
              </td>
              <td className="px-3 py-2.5">
                {active && canRevokeRow ? (
                  <GrantRevokeButton grantId={id} resource="module" />
                ) : (
                  <span className="text-[var(--bomi-text-muted)]">–</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </GrantsTableShell>
  );
}