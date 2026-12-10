import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { inventoryItemsToOptions, locationsToOptions } from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { ContentSection } from "../../../components/ContentSection";
import { RecordPanel } from "../../../components/RecordPanel";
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
  const itemOpts = items.ok ? inventoryItemsToOptions(items.data) : [];
  const locOpts = locations.ok ? locationsToOptions(locations.data) : [];
  const move = canAny(p, "inventory.move", nodes);
  const adjust = canAny(p, "inventory.adjust", nodes);
  const count = canAny(p, "inventory.count", nodes);

  return (
    <main>
      <PageHeader
        title="Inventory"
        description="Stock items, locations, calculated on-hand stock, immutable movements and counts."
      />
      <ContentSection title="Registers">
        <DataPanel title="Stock items" className="mt-0" result={items} columns={["name", "scope_type", "created_at"]} />
        <DataPanel title="Locations" className="mt-0" result={locations} columns={["name", "scope_type", "created_at"]} />
      </ContentSection>
      <ContentSection title="Balances & activity">
        <DataPanel
          title="Stock levels"
          className="mt-0"
          result={levels}
          columns={["item_name", "location_name", "on_hand_quantity", "scope_type"]}
          empty="No stock-level row is visible."
        />
        <DataPanel
          title="Stock movements"
          className="mt-0"
          result={movements}
          columns={["created_at", "movement_kind", "quantity", "reason"]}
        />
        <DataPanel
          title="Inventory counts"
          className="mt-0"
          result={counts}
          columns={["counted_quantity", "on_hand_quantity", "reason", "created_at"]}
        />
      </ContentSection>
      {(canAny(p, "inventory.manage", nodes) || move || adjust || count) && (
        <RecordPanel title="Stock actions" className="mt-10">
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
            {
              name: "itemId",
              label: "Item",
              required: true,
              type: "entity",
              entityOptions: itemOpts,
            },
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
              label: "Source location",
              type: "entity",
              entityOptions: locOpts,
            },
            {
              name: "destinationLocationId",
              label: "Destination location",
              type: "entity",
              entityOptions: locOpts,
            },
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
            {
              name: "itemId",
              label: "Item",
              required: true,
              type: "entity",
              entityOptions: itemOpts,
            },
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
              label: "Decrease at location",
              type: "entity",
              entityOptions: locOpts,
            },
            {
              name: "destinationLocationId",
              label: "Increase at location",
              type: "entity",
              entityOptions: locOpts,
            },
            { name: "reason", label: "Adjustment reason", required: true, type: "textarea" },
          ]}
          submitLabel="Record adjustment"
        />
      )}
      {count && (
        <ApiForm
          title="Record stock count"
          description="Stores counted quantity beside on-hand at count time. Use a separate adjustment if stock must change."
          endpoint="/api/bomi/business-control/inventory/counts"
          nodes={nodes}
          fields={[
            {
              name: "itemId",
              label: "Item",
              required: true,
              type: "entity",
              entityOptions: itemOpts,
            },
            {
              name: "locationId",
              label: "Location",
              required: true,
              type: "entity",
              entityOptions: locOpts,
            },
            {
              name: "countedQuantity",
              label: "Counted quantity",
              required: true,
              type: "number",
              min: "0",
              step: "0.0001",
            },
            { name: "reason", label: "Count reason / source", required: true, type: "textarea" },
          ]}
          submitLabel="Record count"
          testId="form-inventory-count"
        />
      )}
        </RecordPanel>
      )}
    </main>
  );
}