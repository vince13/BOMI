"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";
import type { CommerceOrderStatus } from "../../../../../packages/contracts/src/storefront-commerce";
import type { OrderOperatorOption } from "../../lib/orders.server";
import { orderActionLabel } from "../../lib/orders.server";

export function OrderActionPanel({
  orderId,
  status,
  fulfilmentMethod,
  allowedTransitions,
  canManage,
  operators,
  assignedUserAccountId,
}: {
  orderId: string;
  status: CommerceOrderStatus;
  fulfilmentMethod: "delivery" | "collection";
  allowedTransitions: readonly CommerceOrderStatus[];
  canManage: boolean;
  operators: readonly OrderOperatorOption[];
  assignedUserAccountId: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [assigned, setAssigned] = useState(assignedUserAccountId ?? "");

  async function post(path: string, body: unknown, successMessage: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "The order could not be updated.");
      }
      toast.success(successMessage);
      setReason("");
      router.refresh();
    } catch (updateError) {
      const message =
        updateError instanceof Error ? updateError.message : "The order could not be updated.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(next: CommerceOrderStatus) {
    await post(
      `/api/bomi/commerce/orders/${encodeURIComponent(orderId)}/status`,
      { status: next, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      "Order updated.",
    );
  }

  async function updateAssignment(value: string) {
    const previous = assigned;
    setAssigned(value);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/bomi/commerce/orders/${encodeURIComponent(orderId)}/assign`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({ assignedUserAccountId: value || null }),
        },
      );
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message ?? "The assignment could not be saved.");
      toast.success(value ? "Order assigned." : "Order unassigned.");
      router.refresh();
    } catch (updateError) {
      setAssigned(previous);
      const message =
        updateError instanceof Error ? updateError.message : "The assignment could not be saved.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) {
    return (
      <p className="rounded-2xl border border-[var(--bs-line)] bg-white/70 p-4 text-sm leading-relaxed text-[var(--bs-muted)]">
        You have read-only access to this order. Ask an administrator for{" "}
        <code>commerce.order.manage</code> at this business to update status or assign the order.
      </p>
    );
  }

  return (
    <div className="grid gap-5">
      {allowedTransitions.length === 0 ? (
        <p className="rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-xs leading-relaxed text-[var(--bs-muted)]">
          This order is in a terminal state and cannot move further.
        </p>
      ) : (
        <div className="grid gap-3">
          <label htmlFor="order-action-reason" className="bs-label">
            Action note <span className="normal-case tracking-normal">(optional)</span>
          </label>
          <textarea
            id="order-action-reason"
            className="bs-textarea"
            value={reason}
            maxLength={1000}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Recorded in the order timeline, e.g. customer called to cancel."
          />
          <div className="flex flex-wrap gap-2">
            {allowedTransitions.map((next) => {
              const label = orderActionLabel(status, next, fulfilmentMethod);
              const terminal = next === "cancelled" || next === "rejected";
              return (
                <button
                  key={next}
                  type="button"
                  disabled={busy}
                  onClick={() => void updateStatus(next)}
                  className={`bs-btn ${terminal ? "bs-btn-light" : "bs-btn-primary"}`}
                >
                  {busy ? "Saving…" : label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-2 border-t border-[var(--bs-line)] pt-4">
        <label htmlFor="order-assignee" className="bs-label">
          Assigned operator
        </label>
        <select
          id="order-assignee"
          className="bs-select"
          value={assigned}
          disabled={busy}
          onChange={(event) => void updateAssignment(event.target.value)}
        >
          <option value="">Unassigned</option>
          {operators.map((operator) => (
            <option key={operator.id} value={operator.id}>
              {operator.displayName}
            </option>
          ))}
          {assigned && !operators.some((operator) => operator.id === assigned) ? (
            <option value={assigned}>Assigned team member</option>
          ) : null}
        </select>
        <p className="text-xs text-[var(--bs-muted)]">
          Assignment is internal and never shown on customer tracking.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-[#e4b4b4] bg-[#fff4f4] p-3 text-sm text-[#8c2424]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
