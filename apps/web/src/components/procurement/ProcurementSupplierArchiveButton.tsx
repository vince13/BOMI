"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProcurementSupplierArchiveButton({
  supplierId,
  archived,
  canManage,
}: {
  supplierId: string;
  archived: boolean;
  canManage: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!canManage) return null;

  async function toggle() {
    setSaving(true);
    setError("");
    try {
      const path = archived
        ? `/api/bomi/business-control/procurement/suppliers/${supplierId}/unarchive`
        : `/api/bomi/business-control/procurement/suppliers/${supplierId}/archive`;
      const response = await fetch(path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "x-bomi-request": "1",
        },
        body: JSON.stringify({}),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "The supplier could not be updated.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The supplier could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={saving}
        onClick={toggle}
        className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--bomi-text-muted)] hover:border-[var(--bomi-copper)] hover:text-[var(--bomi-ink)] disabled:opacity-60"
      >
        {saving ? "…" : archived ? "Restore" : "Archive"}
      </button>
      {error ? <p className="text-xs text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
    </div>
  );
}