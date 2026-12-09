import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { GrantRevokeButton } from "./GrantRevokeButton";
import { Unavailable } from "./DataPanel";

export function ModuleGrantsTable({
  result,
  canRevoke,
}: {
  result: ApiResult<JsonRecord[]>;
  canRevoke: boolean;
}) {
  if (!result.ok) return <Unavailable result={result} />;
  if (result.data.length === 0) {
    return (
      <p className="mt-3 text-sm text-[var(--bomi-muted)]" role="status">
        No module access grants are visible.
      </p>
    );
  }
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--bomi-line)]">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b bg-white/80">
          <tr>
            <th className="px-3 py-2 font-medium">User</th>
            <th className="px-3 py-2 font-medium">Cross-module route</th>
            <th className="px-3 py-2 font-medium">Scope</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Action</th>
          </tr>
        </thead>
        <tbody>
          {result.data.map((row) => {
            const id = String(row.id);
            const active = row.status === "active";
            return (
              <tr key={id} className="border-b border-[var(--bomi-line)] last:border-0">
                <td className="px-3 py-2">{String(row.actor_label ?? row.actor_user_account_id)}</td>
                <td className="px-3 py-2 font-mono text-xs">
                  {String(row.route_label ?? `${row.source_module} → ${row.target_module}`)}
                </td>
                <td className="px-3 py-2">{String(row.scope_label ?? row.scope_type)}</td>
                <td className="px-3 py-2">{String(row.status)}</td>
                <td className="px-3 py-2">
                  {active && canRevoke ? (
                    <GrantRevokeButton grantId={id} resource="module" />
                  ) : (
                    <span className="text-[var(--bomi-muted)]">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}