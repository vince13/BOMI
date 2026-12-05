import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function InventoryWorkspace() {
  const [nodes, ps, items, locations, levels, movements, counts] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/stock-levels"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/movements"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/counts"),
  ]);
  const p = ps.ok ? ps.data : [];
  const move = canAny(p, "inventory.move", nodes);
  const adjust = canAny(p, "inventory.adjust", nodes);
  return (
    <main>
      <PageHeader
        title="Inventory"
        description="Stock items, locations, calculated on-hand stock, immutable movements and counts. Stock cannot be edited directly; stock levels are calculated, not a second ledger."
      />
      <DataPanel
        title="Stock items"
        result={items}
        columns={["name", "scope_type", "scope_id", "owner_user_account_id", "created_at"]}
      />
      <DataPanel
        title="Locations"
        result={locations}
        columns={["name", "scope_type", "scope_id", "owner_user_account_id", "created_at"]}
      />
      <DataPanel
        title="Stock levels"
        result={levels}
        columns={["item_name", "location_name", "on_hand_quantity", "scope_type", "scope_id"]}
        empty="No stock-level row is visible; no zero stock is inferred."
      />
      <DataPanel
        title="Stock movements / history"
        result={movements}
        columns={[
          "created_at",
          "movement_kind",
          "item_id",
          "quantity",
          "source_location_id",
          "destination_location_id",
          "reason",
          "receipt_id",
        ]}
      />
      <DataPanel
        title="Inventory counts"
        result={counts}
        columns={[
          "item_id",
          "location_id",
          "counted_quantity",
          "on_hand_quantity",
          "reason",
          "created_at",
        ]}
      />
      {canAny(p, "inventory.manage", nodes) && (
        <ApiForm
          title="Add stock item"
          endpoint="/api/bomi/business-control/inventory/items"
          nodes={nodes}
          fields={[{ name: "name", label: "Item name", required: true }]}
          submitLabel="Add item"
        />
      )}
      {canAny(p, "inventory.manage", nodes) && (
        <ApiForm
          title="Add stock location"
          endpoint="/api/bomi/business-control/inventory/locations"
          nodes={nodes}
          fields={[{ name: "name", label: "Location name", required: true }]}
          submitLabel="Add location"
        />
      )}
      {move && (
        <ApiForm
          title="Move stock"
          endpoint="/api/bomi/business-control/inventory/stock-movements"
          nodes={nodes}
          fields={[
            { name: "kind", label: "Movement", type: "select", options: ["transfer", "issue"] },
            { name: "itemId", label: "Item UUID", required: true, type: "uuid" },
            {
              name: "quantity",
              label: "Quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            { name: "sourceLocationId", label: "Source location UUID", type: "uuid" },
            { name: "destinationLocationId", label: "Destination location UUID", type: "uuid" },
            { name: "reason", label: "Reason", type: "textarea" },
          ]}
          submitLabel="Record movement"
        />
      )}
      {adjust && (
        <ApiForm
          title="Adjust stock"
          endpoint="/api/bomi/business-control/inventory/stock-movements"
          nodes={nodes}
          hidden={{ kind: "adjustment" }}
          fields={[
            { name: "itemId", label: "Item UUID", required: true, type: "uuid" },
            {
              name: "quantity",
              label: "Quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            {
              name: "sourceLocationId",
              label: "Source location UUID",
              type: "uuid",
              help: "Decrease stock at source.",
            },
            {
              name: "destinationLocationId",
              label: "Destination location UUID",
              type: "uuid",
              help: "Increase stock at destination.",
            },
            { name: "reason", label: "Adjustment reason", required: true, type: "textarea" },
          ]}
          submitLabel="Record adjustment"
        />
      )}
    </main>
  );
}
