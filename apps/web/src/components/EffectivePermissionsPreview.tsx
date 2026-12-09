"use client";

import { useState } from "react";
import type { EntityOption } from "../lib/entity-options";

type PreviewRow = {
  code: string;
  scope_type: string;
  scope_id: string | null;
  source: string;
};

export function EffectivePermissionsPreview({
  userOptions,
  businessOptions,
}: {
  userOptions: readonly EntityOption[];
  businessOptions: readonly EntityOption[];
}) {
  const [userId, setUserId] = useState(userOptions[0]?.id ?? "");
  const [businessId, setBusinessId] = useState(businessOptions[0]?.id ?? "");
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadPreview() {
    if (!userId || !businessId) {
      setError("Choose a user and a business.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        actorUserAccountId: userId,
        scopeType: "business",
        scopeId: businessId,
      });
      const response = await fetch(
        `/api/bomi/organisation/directory/effective-permissions?${params.toString()}`,
        { credentials: "same-origin" },
      );
      const body = (await response.json()) as PreviewRow[] | { message?: string };
      if (!response.ok) {
        setRows(null);
        setError("message" in body ? (body.message ?? "Preview failed.") : "Preview failed.");
        return;
      }
      setRows(body as PreviewRow[]);
    } catch {
      setRows(null);
      setError("Preview could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  const disabled = userOptions.length === 0 || businessOptions.length === 0;

  return (
    <section className="mt-8 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-lg font-semibold">Effective permissions preview</h2>
      <p className="mt-1 text-sm text-[var(--bomi-muted)]">
        Active permission grants for the selected user at an exact business node (not tenant-wide
        or child nodes).
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="preview-user" className="block text-sm font-medium">
            User
          </label>
          <select
            id="preview-user"
            className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            disabled={disabled}
          >
            {userOptions.length === 0 ? (
              <option value="">No users</option>
            ) : (
              userOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label htmlFor="preview-business" className="block text-sm font-medium">
            Business
          </label>
          <select
            id="preview-business"
            className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
            value={businessId}
            onChange={(event) => setBusinessId(event.target.value)}
            disabled={disabled}
          >
            {businessOptions.length === 0 ? (
              <option value="">No businesses</option>
            ) : (
              businessOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
      <button
        type="button"
        className="mt-4 rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50"
        disabled={disabled || loading}
        onClick={() => void loadPreview()}
      >
        {loading ? "Loading…" : "Load preview"}
      </button>
      {error ? (
        <p className="mt-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {rows && rows.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--bomi-muted)]">
          No active permission grants at this business scope for this user.
        </p>
      ) : null}
      {rows && rows.length > 0 ? (
        <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--bomi-line)]">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b bg-white/80">
              <tr>
                <th className="px-3 py-2 font-medium">Permission</th>
                <th className="px-3 py-2 font-medium">Grant table</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.code}-${row.source}-${index}`}
                  className="border-b border-[var(--bomi-line)] last:border-0"
                >
                  <td className="px-3 py-2 font-mono text-xs">{row.code}</td>
                  <td className="px-3 py-2 text-xs text-[var(--bomi-muted)]">{row.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}