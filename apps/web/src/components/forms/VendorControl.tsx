"use client";

import { useState } from "react";
import type { ExpenseVendor, VendorProcurementPromotionScope } from "../../lib/forms-schema";
import { VendorProcurementPromotion } from "./VendorProcurementPromotion";

export interface VendorValue {
  vendorId: string | null;
  name: string;
  address: string;
  phone: string;
  accountNumber: string;
  bank: string;
}

export const EMPTY_VENDOR: VendorValue = {
  vendorId: null,
  name: "",
  address: "",
  phone: "",
  accountNumber: "",
  bank: "",
};

const inputClass = "bomi-input bomi-focus-ring w-full";

export function VendorControl({
  vendors,
  value,
  onChange,
  onVendorSaved,
  disabled = false,
  compact = false,
  label = "Vendor",
  persistEnabled = true,
  hideSelectLabel = false,
  tableRow = false,
  promotionScopes = [],
}: {
  vendors: readonly ExpenseVendor[];
  value: VendorValue;
  onChange: (next: VendorValue) => void;
  onVendorSaved: (vendor: ExpenseVendor) => void;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
  persistEnabled?: boolean;
  /** When the table header already names the column (per-line vendor rows). */
  hideSelectLabel?: boolean;
  /** Tighter stack for desktop table cells. */
  tableRow?: boolean;
  promotionScopes?: readonly VendorProcurementPromotionScope[];
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const selected = vendors.find((vendor) => vendor.id === value.vendorId);

  function choose(vendorId: string) {
    setError("");
    setMessage("");
    if (!vendorId) {
      onChange({ ...EMPTY_VENDOR });
      return;
    }
    const vendor = vendors.find((item) => item.id === vendorId);
    if (!vendor) return;
    onChange({
      vendorId: vendor.id,
      name: vendor.name,
      address: vendor.address ?? "",
      phone: vendor.phone ?? "",
      accountNumber: vendor.accountNumber ?? "",
      bank: vendor.bank ?? "",
    });
  }

  async function saveVendor() {
    setError("");
    setMessage("");
    if (!value.name.trim()) {
      setError("Enter a vendor name.");
      return;
    }
    if (!value.address.trim()) {
      setError("Enter the vendor address.");
      return;
    }
    if (!value.phone.trim()) {
      setError("Enter the vendor phone number.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/bomi/forms/vendors", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          name: value.name.trim(),
          address: value.address.trim(),
          phone: value.phone.trim(),
          accountNumber: value.accountNumber.trim() || undefined,
          bank: value.bank.trim() || undefined,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as ExpenseVendor & {
        message?: string;
      };
      if (!response.ok || !body.id) {
        setError(body.message ?? "The vendor could not be saved.");
        return;
      }
      const vendor: ExpenseVendor = {
        id: body.id,
        name: body.name,
        address: body.address ?? null,
        phone: body.phone ?? null,
        accountNumber: body.accountNumber ?? null,
        bank: body.bank ?? null,
        linkedProcurementSupplierId: body.linkedProcurementSupplierId ?? null,
        promotedProcurementScopeType: body.promotedProcurementScopeType ?? null,
        promotedProcurementScopeId: body.promotedProcurementScopeId ?? null,
        linkedSupplierName: body.linkedSupplierName ?? null,
      };
      onVendorSaved(vendor);
      onChange({
        vendorId: vendor.id,
        name: vendor.name,
        address: vendor.address ?? "",
        phone: vendor.phone ?? "",
        accountNumber: vendor.accountNumber ?? "",
        bank: vendor.bank ?? "",
      });
      setMessage("Saved for reuse.");
    } catch {
      setError("The vendor could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const nameLabelVisible = compact && (tableRow || hideSelectLabel);
  const fieldLabelClass = nameLabelVisible
    ? "block text-xs font-medium text-[var(--bomi-text-muted)]"
    : tableRow
      ? "sr-only"
      : "block text-xs font-medium text-[var(--bomi-text-muted)]";

  const savedVendorRecord =
    value.vendorId != null ? vendors.find((item) => item.id === value.vendorId) : undefined;

  function handleVendorPromoted(updated: ExpenseVendor) {
    onVendorSaved(updated);
    onChange({
      vendorId: updated.id,
      name: updated.name,
      address: updated.address ?? "",
      phone: updated.phone ?? "",
      accountNumber: updated.accountNumber ?? "",
      bank: updated.bank ?? "",
    });
  }

  const nameField = (
    <label className={fieldLabelClass}>
      Vendor name
      <input
        className={inputClass}
        value={value.name}
        disabled={disabled}
        placeholder="Shop or supplier"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, vendorId: null, name: event.target.value });
        }}
      />
    </label>
  );
  const addressField = (
    <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
      Address
      <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
        *
      </span>
      <input
        className={inputClass}
        value={value.address}
        disabled={disabled}
        required
        placeholder="Street, area, city"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, address: event.target.value });
        }}
      />
    </label>
  );
  const phoneField = (
    <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
      Phone
      <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
        *
      </span>
      <input
        className={inputClass}
        value={value.phone}
        disabled={disabled}
        required
        inputMode="tel"
        placeholder="Contact number"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, phone: event.target.value });
        }}
      />
    </label>
  );
  const accountField = (
    <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
      Account number
      <input
        className={inputClass}
        value={value.accountNumber}
        disabled={disabled}
        inputMode="numeric"
        placeholder="For bank transfer"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, accountNumber: event.target.value });
        }}
      />
    </label>
  );
  const bankField = (
    <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
      Bank
      <input
        className={inputClass}
        value={value.bank}
        disabled={disabled}
        placeholder="Bank name"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, bank: event.target.value });
        }}
      />
    </label>
  );

  const detailFields = (
    <div className="grid gap-2 sm:grid-cols-2">
      {addressField}
      {phoneField}
      {accountField}
      {bankField}
    </div>
  );

  const rootClass = compact
    ? tableRow
      ? "space-y-1.5"
      : "space-y-2"
    : "space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3";

  return (
    <div className={rootClass}>
      <label
        className={
          hideSelectLabel
            ? "block"
            : "block text-xs font-medium text-[var(--bomi-text-muted)]"
        }
      >
        {hideSelectLabel ? (
          <span className="sr-only">{label}</span>
        ) : (
          <span className="mb-1 block">{label}</span>
        )}
        <select
          className={inputClass}
          value={value.vendorId ?? ""}
          disabled={disabled}
          onChange={(event) => choose(event.target.value)}
        >
          <option value="">Choose a saved vendor</option>
          {vendors.map((vendor) => (
            <option key={vendor.id} value={vendor.id}>
              {vendor.name}
            </option>
          ))}
        </select>
      </label>

      {compact && persistEnabled ? (
        <p className="text-[0.65rem] leading-snug text-[var(--bomi-text-muted)]">
          Choose a saved vendor or enter a new vendor name below.
        </p>
      ) : null}

      {compact ? (
        <div className="space-y-2">
          {nameField}
          <details className="text-xs text-[var(--bomi-text-muted)]">
            <summary className="cursor-pointer">Address, phone, and bank details</summary>
            <div className="mt-2 space-y-2">{detailFields}</div>
          </details>
        </div>
      ) : (
        <div className="space-y-2">
          {nameField}
          {detailFields}
        </div>
      )}

      <div
        className={`flex flex-wrap items-center gap-1.5 ${tableRow && disabled ? "hidden" : ""}`}
      >
        {persistEnabled && !disabled ? (
          <button
            type="button"
            onClick={() => void saveVendor()}
            disabled={
              saving || !value.name.trim() || !value.address.trim() || !value.phone.trim()
            }
            className="bomi-btn-secondary bomi-focus-ring px-2 py-1 text-xs disabled:opacity-50"
          >
            {saving ? "Saving…" : selected ? "Update saved vendor" : "Save vendor"}
          </button>
        ) : persistEnabled ? null : (
          <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
            Type the shop name with address and phone. Saved vendors can be chosen from the list.
          </span>
        )}
        {selected && !disabled ? (
          <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
            Saved vendor · selectable next time
          </span>
        ) : null}
        {persistEnabled && savedVendorRecord ? (
          <VendorProcurementPromotion
            vendor={savedVendorRecord}
            promotionScopes={promotionScopes}
            onPromoted={handleVendorPromoted}
            disabled={disabled}
          />
        ) : null}
        {message ? (
          <span role="status" className="text-[0.65rem] text-[var(--bomi-good)]">
            {message}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-red-900">
          {error}
        </p>
      ) : null}
    </div>
  );
}