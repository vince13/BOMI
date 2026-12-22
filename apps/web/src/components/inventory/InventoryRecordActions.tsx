"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiForm } from "../ApiForm";
import type { NodeChoice } from "../../lib/organisation.server";

export function InventoryArchiveButton({
  kind,
  recordId,
  archived,
  canManage,
  compact = true,
}: {
  kind: "items" | "locations";
  recordId: string;
  archived: boolean;
  canManage: boolean;
  compact?: boolean;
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
        ? `/api/bomi/business-control/inventory/${kind}/${recordId}/unarchive`
        : `/api/bomi/business-control/inventory/${kind}/${recordId}/archive`;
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
        const hint =
          payload?.message === "Permission is not granted."
            ? " You need inventory.manage at this item’s scope (see Access & permissions)."
            : "";
        throw new Error((payload?.message ?? "The record could not be updated.") + hint);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The record could not be updated.");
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
        className={
          compact
            ? "text-sm font-semibold text-[var(--bomi-copper)] disabled:opacity-60"
            : "rounded-md border border-[var(--bomi-border)] px-3 py-1.5 text-sm font-semibold"
        }
      >
        {saving ? "…" : archived ? "Restore" : "Archive"}
      </button>
      {error ? <p className="text-xs text-[var(--bomi-danger,#9b2c2c)]">{error}</p> : null}
    </div>
  );
}

export function InventoryItemEditForm({
  itemId,
  initialName,
  initialSku,
  nodes,
  onDone,
}: {
  itemId: string;
  initialName: string;
  initialSku: string;
  nodes: readonly NodeChoice[];
  onDone: () => void;
}) {
  return (
    <div className="mt-2 rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
      <ApiForm
        title="Edit stock item"
        description="Name and SKU are visible in registers and pickers. Archiving hides the item from new orders."
        endpoint={`/api/bomi/business-control/inventory/items/${itemId}`}
        method="PATCH"
        scope={false}
        nodes={nodes}
        fields={[
          {
            name: "name",
            label: "Item name",
            required: true,
            defaultValue: initialName,
          },
          {
            name: "sku",
            label: "SKU / short code",
            placeholder: "Optional, e.g. FLR-01",
            defaultValue: initialSku,
          },
        ]}
        submitLabel="Save item"
      />
      <button
        type="button"
        className="mt-2 text-sm font-semibold text-[var(--bomi-text-muted)] underline-offset-2 hover:underline"
        onClick={onDone}
      >
        Cancel
      </button>
    </div>
  );
}

export function InventoryLocationEditForm({
  locationId,
  initialName,
  nodes,
  onDone,
}: {
  locationId: string;
  initialName: string;
  nodes: readonly NodeChoice[];
  onDone: () => void;
}) {
  return (
    <div className="mt-2 rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
      <ApiForm
        title="Edit location"
        endpoint={`/api/bomi/business-control/inventory/locations/${locationId}`}
        method="PATCH"
        scope={false}
        nodes={nodes}
        fields={[
          {
            name: "name",
            label: "Location name",
            required: true,
            defaultValue: initialName,
          },
        ]}
        submitLabel="Save location"
      />
      <button
        type="button"
        className="mt-2 text-sm font-semibold text-[var(--bomi-text-muted)] underline-offset-2 hover:underline"
        onClick={onDone}
      >
        Cancel
      </button>
    </div>
  );
}