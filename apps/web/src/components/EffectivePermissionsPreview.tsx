"use client";

import { useState } from "react";
import type { EntityOption } from "../lib/entity-options";
import { FormCard } from "./FormCard";

type PreviewRow = {
  code: string;
  scope_type: string;
  scope_id: string | null;
  source: string;
};

export function EffectivePermissionsPreview({
  userOptions,
  businessOptions,
  defaultBusinessId,
}: {
  userOptions: readonly EntityOption[];
  businessOptions: readonly EntityOption[];
  defaultBusinessId?: string | null;
}) {
  const [userId, setUserId] = useState(userOptions[0]?.id ?? "");
  const initialBusinessId =
    defaultBusinessId && businessOptions.some((row) => row.id === defaultBusinessId)
      ? defaultBusinessId
      : businessOptions[0]?.id ?? "";
  const [businessId, setBusinessId] = useState(initialBusinessId);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [previewOpen, setPreviewOpen] = useState(true);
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
      setPreviewOpen(true);
    } catch {
      setRows(null);
      setError("Preview could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  const disabled = userOptions.length === 0 || businessOptions.length === 0;

  return (
    <FormCard
      title="Effective permissions preview"
      description="Active grants for the selected user at one business node (not tenant-wide)."
      className="mt-0"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="preview-user" className="block text-sm font-medium">
            User
          </label>
          <select
            id="preview-user"
            className="bomi-input bomi-focus-ring"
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
            className="bomi-input bomi-focus-ring"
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
        className="bomi-btn-primary bomi-focus-ring mt-4"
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
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[var(--bomi-text-muted)]">
              {rows.length} active grant{rows.length === 1 ? "" : "s"} at this business scope.
            </p>
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring text-xs"
              aria-expanded={previewOpen}
              onClick={() => setPreviewOpen((open) => !open)}
            >
              {previewOpen ? "Collapse preview" : "Show preview"}
            </button>
          </div>
          {previewOpen ? (
            <div className="mt-2 overflow-x-auto rounded-lg border border-[var(--bomi-line)]">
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
        </div>
      ) : null}
    </FormCard>
  );
}