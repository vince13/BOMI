"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { INDUSTRY_MODULE_OPTIONS } from "../../lib/access-admin.server";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useToast } from "../ToastProvider";

export type ActivationRow = {
  id: string;
  module_code?: string;
  scope_type?: string;
  scope_id?: string;
  status?: string;
};

export type ActivityHistoryEntry = {
  id?: string;
  module_code?: string;
  module_label?: string;
  scope_summary?: string;
  actor_label?: string;
  actor_email?: string | null;
  action?: string;
  occurred_at?: string | Date;
  previous_status?: string | null;
  status_before?: string;
  status_after?: string;
  status_transition?: string;
};

type ImpactPreview = {
  ineligibleActiveGrants?: {
    industryModulePermissionGrants?: { count: number };
    accessPermissionGrants?: { count: number };
    moduleAccessGrants?: { count: number };
  };
};

export function RegisteredActivitiesPanel({
  businessId,
  businessLabel,
  activations,
  canManage,
  history,
}: {
  businessId: string;
  businessLabel: string;
  activations: ActivationRow[];
  canManage: boolean;
  history?: readonly ActivityHistoryEntry[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [addModule, setAddModule] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [withdrawStep, setWithdrawStep] = useState<"idle" | "preview" | "confirm">("idle");
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [impact, setImpact] = useState<ImpactPreview | null>(null);
  const [reactivateId, setReactivateId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      activations.filter(
        (row) => row.scope_type === "business" && String(row.scope_id) === businessId,
      ),
    [activations, businessId],
  );

  const registeredModules = useMemo(
    () => new Set(rows.map((r) => String(r.module_code))),
    [rows],
  );

  const addOptions = INDUSTRY_MODULE_OPTIONS.filter((option) => !registeredModules.has(option.id));

  async function addActivity() {
    if (!canManage || !addModule || addLoading) return;
    setAddLoading(true);
    try {
      const response = await fetch("/api/bomi/organisation/module-activations", {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          moduleCode: addModule,
          scopeType: "business",
          scopeId: businessId,
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(result.message ?? "Could not register activity.");
        return;
      }
      toast.success("Activity registered.");
      setAddModule("");
      router.refresh();
    } catch {
      toast.error("Could not register activity.");
    } finally {
      setAddLoading(false);
    }
  }

  async function loadPreview(activationId: string, moduleCode: string) {
    setWithdrawId(activationId);
    setWithdrawStep("preview");
    setImpact(null);
    setWithdrawLoading(true);
    try {
      const params = new URLSearchParams({
        scopeType: "business",
        scopeId: businessId,
        withdrawModuleCode: moduleCode,
      });
      const response = await fetch(
        `/api/bomi/organisation/module-activations/impact-preview?${params}`,
        { credentials: "same-origin", headers: { "x-bomi-request": "1" } },
      );
      const result = (await response.json()) as ImpactPreview & { message?: string };
      if (!response.ok) {
        toast.error(result.message ?? "Impact preview failed.");
        setWithdrawStep("idle");
        setWithdrawId(null);
        return;
      }
      setImpact(result);
      setWithdrawStep("confirm");
    } catch {
      toast.error("Impact preview failed.");
      setWithdrawStep("idle");
      setWithdrawId(null);
    } finally {
      setWithdrawLoading(false);
    }
  }

  async function confirmWithdraw() {
    if (!withdrawId || withdrawLoading) return;
    setWithdrawLoading(true);
    try {
      const response = await fetch(`/api/bomi/organisation/module-activations/${withdrawId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({ status: "withdrawn" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(result.message ?? "Withdraw failed.");
        return;
      }
      toast.success("Activity withdrawn.");
      setWithdrawId(null);
      setWithdrawStep("idle");
      setImpact(null);
      router.refresh();
    } catch {
      toast.error("Withdraw failed.");
    } finally {
      setWithdrawLoading(false);
    }
  }

  async function reactivate(activationId: string) {
    if (!canManage || reactivateId || withdrawLoading) return;
    setReactivateId(activationId);
    try {
      const response = await fetch(`/api/bomi/organisation/module-activations/${activationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({ status: "active" }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(result.message ?? "Reactivate failed.");
        return;
      }
      toast.success("Activity reactivated.");
      router.refresh();
    } catch {
      toast.error("Reactivate failed.");
    } finally {
      setReactivateId(null);
    }
  }

  function labelForModule(code: string) {
    return INDUSTRY_MODULE_OPTIONS.find((option) => option.id === code)?.label ?? code;
  }

  const ineligibleCount =
    (impact?.ineligibleActiveGrants?.industryModulePermissionGrants?.count ?? 0) +
    (impact?.ineligibleActiveGrants?.accessPermissionGrants?.count ?? 0) +
    (impact?.ineligibleActiveGrants?.moduleAccessGrants?.count ?? 0);

  return (
    <div className="space-y-4" data-testid="registered-activities-panel">
      <p className="text-sm text-[var(--bomi-text-muted)]">
        <strong>Registered activities</strong> record which industry modules{" "}
        <strong>{businessLabel}</strong> is authorized to operate. They are separate from{" "}
        <strong>permission grants</strong> that authorize individuals. Withdrawing an activity
        blocks new grants immediately; existing grants stay in history until you revoke them
        explicitly below.
      </p>
      <ul className="divide-y divide-[var(--bomi-border)] rounded-lg border border-[var(--bomi-border)]">
        {rows.length === 0 ? (
          <li className="px-4 py-3 text-sm text-[var(--bomi-text-muted)]">
            No activity registrations at this business yet.
          </li>
        ) : (
          rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <span>
                {labelForModule(String(row.module_code))}{" "}
                <span className="text-[var(--bomi-text-muted)]">({row.status})</span>
              </span>
              {canManage && row.status === "active" ? (
                <button
                  type="button"
                  className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-sm"
                  disabled={withdrawLoading}
                  onClick={() => void loadPreview(row.id, String(row.module_code))}
                >
                  Withdraw…
                </button>
              ) : null}
              {canManage && row.status === "withdrawn" ? (
                <button
                  type="button"
                  className="bomi-btn-secondary bomi-focus-ring min-h-9 px-3 text-sm"
                  disabled={reactivateId === row.id}
                  onClick={() => void reactivate(row.id)}
                >
                  {reactivateId === row.id ? "Reactivating…" : "Reactivate"}
                </button>
              ) : null}
            </li>
          ))
        )}
      </ul>
      {history !== undefined ? (
        <div data-testid="registered-activity-history" className="space-y-2">
          <h3 className="text-sm font-semibold text-[var(--bomi-ink)]">Activity history</h3>
          {history.length === 0 ? (
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No activity changes have been recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--bomi-border)] rounded-lg border border-[var(--bomi-border)]">
              {history.map((entry, index) => {
                const moduleLabel =
                  entry.module_label ??
                  labelForModule(String(entry.module_code ?? "")) ??
                  "Registered activity";
                const transition =
                  entry.status_transition ??
                  (entry.status_before && entry.status_before !== "–"
                    ? `${entry.status_before} → ${entry.status_after ?? "–"}`
                    : entry.status_after
                      ? `created as ${entry.status_after}`
                      : "–");
                return (
                  <li
                    key={String(entry.id ?? `history-${index}`)}
                    data-testid="registered-activity-history-row"
                    className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-[var(--bomi-ink)]">
                        {moduleLabel}{" "}
                        <span className="font-normal text-[var(--bomi-text-muted)]">
                          · {transition}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--bomi-text-muted)]">
                        {entry.actor_label ?? "Unknown actor"}
                        {entry.actor_email ? ` (${entry.actor_email})` : ""}
                        {entry.scope_summary ? ` · ${entry.scope_summary}` : ""}
                      </p>
                    </div>
                    <time
                      className="text-xs text-[var(--bomi-text-muted)]"
                      dateTime={
                        entry.occurred_at instanceof Date
                          ? entry.occurred_at.toISOString()
                          : entry.occurred_at
                            ? String(entry.occurred_at)
                            : undefined
                      }
                    >
                      {formatDateTimeWithDisplay(entry.occurred_at)}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
      {withdrawStep !== "idle" && withdrawId ? (
        <div
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
          role="dialog"
          aria-labelledby="withdraw-impact-title"
        >
          <p id="withdraw-impact-title" className="font-medium">
            Confirm activity withdrawal
          </p>
          {withdrawStep === "preview" && withdrawLoading ? (
            <p className="mt-2 text-[var(--bomi-text-muted)]">Loading impact preview…</p>
          ) : null}
          {withdrawStep === "confirm" ? (
            <>
              <p className="mt-2 text-[var(--bomi-text-muted)]">
                {ineligibleCount > 0
                  ? `${ineligibleCount} active grant(s) would become ineligible for new operations at this business. They will remain on record until revoked in the grant tables below.`
                  : "No active grants would become ineligible at this business."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="bomi-btn-primary bomi-focus-ring min-h-9 px-3 text-sm"
                  disabled={withdrawLoading}
                  onClick={() => void confirmWithdraw()}
                >
                  {withdrawLoading ? "Withdrawing…" : "Confirm withdraw"}
                </button>
                <button
                  type="button"
                  className="bomi-focus-ring text-sm text-[var(--bomi-text-muted)] underline"
                  disabled={withdrawLoading}
                  onClick={() => {
                    setWithdrawStep("idle");
                    setWithdrawId(null);
                    setImpact(null);
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {canManage && addOptions.length > 0 ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Register activity
            <select
              className="bomi-input min-h-10 min-w-[14rem]"
              value={addModule}
              onChange={(event) => setAddModule(event.target.value)}
            >
              <option value="">Select module…</option>
              {addOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="bomi-btn-primary bomi-focus-ring min-h-10 px-4 text-sm disabled:opacity-50"
            disabled={!addModule || addLoading}
            onClick={() => void addActivity()}
          >
            {addLoading ? "Registering…" : "Register"}
          </button>
        </div>
      ) : null}
    </div>
  );
}