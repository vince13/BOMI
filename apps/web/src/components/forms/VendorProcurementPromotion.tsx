"use client";

import { useState } from "react";
import Link from "next/link";
import type { ExpenseVendor, VendorProcurementPromotionScope } from "../../lib/forms-schema";

export function VendorProcurementPromotion({
  vendor,
  promotionScopes,
  onPromoted,
  disabled = false,
}: {
  vendor: ExpenseVendor;
  promotionScopes: readonly VendorProcurementPromotionScope[];
  onPromoted: (updated: ExpenseVendor) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [scopeKey, setScopeKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const linked = Boolean(vendor.linkedProcurementSupplierId);
  const canPromote = promotionScopes.length > 0 && vendor.id && !disabled;

  async function promote() {
    setError("");
    setMessage("");
    const scope = promotionScopes.find((s) => `${s.scopeType}:${s.scopeId}` === scopeKey);
    if (!scope) {
      setError("Choose where this supplier should be registered in Procurement.");
      return;
    }
    if (!confirmed) {
      setError("Confirm that you want to register this vendor as a procurement supplier.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/bomi/forms/vendors/${encodeURIComponent(vendor.id)}/promote-procurement-supplier`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            scopeType: scope.scopeType,
            scopeId: scope.scopeId,
            confirm: true,
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        procurementSupplierId?: string;
        alreadyLinked?: boolean;
        supplierName?: string;
      };
      if (!res.ok) {
        setError(body.message ?? "Supplier registration failed.");
        return;
      }
      onPromoted({
        ...vendor,
        linkedProcurementSupplierId: body.procurementSupplierId ?? vendor.linkedProcurementSupplierId,
        promotedProcurementScopeType: scope.scopeType,
        promotedProcurementScopeId: scope.scopeId,
        linkedSupplierName: body.supplierName ?? vendor.name,
      });
      setMessage(
        body.alreadyLinked
          ? "This vendor is already linked to a procurement supplier."
          : "Registered as a procurement supplier. It is now available on purchase orders for the selected scope.",
      );
      setOpen(false);
      setConfirmed(false);
    } catch {
      setError("Supplier registration failed.");
    } finally {
      setBusy(false);
    }
  }

  if (linked) {
    return (
      <p className="text-xs text-[var(--bomi-text-muted)]">
        <span className="font-medium text-[var(--bomi-good)]">Registered supplier</span>
        {vendor.linkedSupplierName ? ` · ${vendor.linkedSupplierName}` : null}
        {vendor.promotedProcurementScopeId ? (
          <>
            {" "}
            ·{" "}
            <Link href="/procurement" className="font-medium text-[var(--bomi-copper)] underline">
              Open Procurement
            </Link>
          </>
        ) : null}
      </p>
    );
  }

  if (!canPromote) return null;

  return (
    <div className="text-xs">
      {!open ? (
        <button
          type="button"
          className="font-medium text-[var(--bomi-copper)] underline"
          onClick={() => setOpen(true)}
        >
          Register as a Procurement supplier
        </button>
      ) : (
        <div className="mt-2 space-y-2 rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-2">
          <p className="text-[var(--bomi-text-muted)]">
            Copies name, phone, address, and banking from this vendor into Procurement (email stays
            blank). Phone, address, account number, and bank must be filled on the vendor first.
          </p>
          <label className="block font-medium">
            Procurement scope
            <select
              className="bomi-input bomi-focus-ring mt-1 w-full text-sm"
              value={scopeKey}
              onChange={(e) => setScopeKey(e.target.value)}
            >
              <option value="">Choose scope…</option>
              {promotionScopes.map((scope) => (
                <option key={`${scope.scopeType}:${scope.scopeId}`} value={`${scope.scopeType}:${scope.scopeId}`}>
                  {scope.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>I want to register this vendor as a procurement supplier at the selected scope.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              className="bomi-btn-secondary bomi-focus-ring px-2 py-1 text-xs disabled:opacity-50"
              onClick={() => void promote()}
            >
              {busy ? "Registering…" : "Confirm registration"}
            </button>
            <button
              type="button"
              className="text-xs text-[var(--bomi-text-muted)] underline"
              onClick={() => {
                setOpen(false);
                setConfirmed(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {message ? (
        <p role="status" className="mt-1 text-[var(--bomi-good)]">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 text-red-900">
          {error}
        </p>
      ) : null}
    </div>
  );
}