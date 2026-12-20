"use client";

import { useState } from "react";
import type { ExpenseVendor } from "../../lib/forms-schema";

export interface VendorValue {
  vendorId: string | null;
  name: string;
  address: string;
  phone: string;
}

export const EMPTY_VENDOR: VendorValue = {
  vendorId: null,
  name: "",
  address: "",
  phone: "",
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
}: {
  vendors: readonly ExpenseVendor[];
  value: VendorValue;
  onChange: (next: VendorValue) => void;
  onVendorSaved: (vendor: ExpenseVendor) => void;
  disabled?: boolean;
  compact?: boolean;
  label?: string;
  persistEnabled?: boolean;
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
    });
  }

  async function saveVendor() {
    setError("");
    setMessage("");
    if (!value.name.trim()) {
      setError("Enter a vendor name.");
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
      };
      onVendorSaved(vendor);
      onChange({
        vendorId: vendor.id,
        name: vendor.name,
        address: vendor.address ?? "",
        phone: vendor.phone ?? "",
      });
      setMessage("Saved for reuse.");
    } catch {
      setError("The vendor could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const nameField = (
    <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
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
      <input
        className={inputClass}
        value={value.address}
        disabled={disabled}
        placeholder="Optional"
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
      <input
        className={inputClass}
        value={value.phone}
        disabled={disabled}
        inputMode="tel"
        placeholder="Optional"
        onChange={(event) => {
          setMessage("");
          onChange({ ...value, phone: event.target.value });
        }}
      />
    </label>
  );

  return (
    <div
      className={
        compact
          ? "space-y-2"
          : "space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3"
      }
    >
      <label className="block text-xs font-medium text-[var(--bomi-text-muted)]">
        {label}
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

      {compact ? (
        <div className="space-y-2">
          {nameField}
          <details className="text-xs text-[var(--bomi-text-muted)]">
            <summary className="cursor-pointer">Address and phone</summary>
            <div className="mt-2 space-y-2">
              {addressField}
              {phoneField}
            </div>
          </details>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          {nameField}
          {addressField}
          {phoneField}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {persistEnabled ? (
          <button
            type="button"
            onClick={() => void saveVendor()}
            disabled={disabled || saving || !value.name.trim()}
            className="bomi-btn-secondary bomi-focus-ring px-2 py-1 text-xs disabled:opacity-50"
          >
            {saving ? "Saving…" : selected ? "Update saved vendor" : "Save vendor"}
          </button>
        ) : (
          <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
            Type the shop name. Saved vendors can be chosen from the list.
          </span>
        )}
        {selected ? (
          <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
            Saved vendor · selectable next time
          </span>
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
