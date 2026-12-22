import Link from "next/link";
import { ApiForm } from "./ApiForm";
import type { NodeChoice } from "../lib/organisation.server";
import type { EntityOption } from "../lib/entity-options";

export function ProcurementPrerequisites({
  nodes,
  itemOptions,
  locationOptions,
  canManageInventory,
}: {
  nodes: readonly NodeChoice[];
  itemOptions: readonly EntityOption[];
  locationOptions: readonly EntityOption[];
  canManageInventory: boolean;
}) {
  const needsItem = itemOptions.length === 0;
  const needsLocation = locationOptions.length === 0;
  if (!needsItem && !needsLocation) return null;

  return (
    <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50/80 p-4">
      <h2 className="text-lg font-semibold">Procurement prerequisites</h2>
      <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
        Requisitions and goods receipts need stock items and receive locations. Create them here if
        you can manage inventory, or use the{" "}
        <Link href="/inventory" className="underline">
          inventory workspace
        </Link>
        .
      </p>
      {needsItem && canManageInventory ? (
        <ApiForm
          title="Add stock item (for requisitions)"
          endpoint="/api/bomi/business-control/inventory/items"
          nodes={nodes}
          fields={[{ name: "name", label: "Item name", required: true }]}
          submitLabel="Add item"
        />
      ) : needsItem ? (
        <p className="mt-3 text-sm" role="status">
          No stock items are visible. Inventory management permission is required to add items.
        </p>
      ) : null}
      {needsLocation && canManageInventory ? (
        <ApiForm
          title="Add receive location"
          endpoint="/api/bomi/business-control/inventory/locations"
          nodes={nodes}
          fields={[{ name: "name", label: "Location name", required: true }]}
          submitLabel="Add location"
        />
      ) : needsLocation ? (
        <p className="mt-3 text-sm" role="status">
          No inventory locations are visible. Inventory management permission is required to add locations.
        </p>
      ) : null}
    </section>
  );
}