import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { inventoryItemsToOptions, locationsToOptions } from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { ContentSection } from "../../../components/ContentSection";
import { RecordPanel } from "../../../components/RecordPanel";
import { OperationalMetricGrid } from "../../../components/OperationalMetricGrid";
import { Callout } from "../../../components/Callout";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function InventoryWorkspace() {
  const [nodes, ps, items, locations, levels, movements, counts, summary, variances] =
    await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/stock-levels"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/movements"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/counts"),
      apiGet<JsonRecord>("/api/v1/operational/inventory/operational-summary"),
      apiGet<JsonRecord[]>("/api/v1/operational/inventory/count-variances"),
    ]);
  const p = ps.ok ? ps.data : [];
  const itemOpts = items.ok ? inventoryItemsToOptions(items.data) : [];
  const locOpts = locations.ok ? locationsToOptions(locations.data) : [];
  const move = canAny(p, "inventory.move", nodes);
  const adjust = canAny(p, "inventory.adjust", nodes);
  const count = canAny(p, "inventory.count", nodes);
  const stockConfirm =
    "This will change stock on hand. Confirm the item, location, and quantity are correct.";

  return (
    <main>
      <PageHeader
        title="Inventory"
        description="Stock position by item and location. Movements are permanent; use adjustments with a clear reason when stock must change."
      />
      <ContentSection title="Operational snapshot">
        <OperationalMetricGrid result={summary} />
        {summary.ok && summary.data.reorderThresholdSupported === false ? (
          <Callout tone="info" title="Reorder alerts">
            Low-stock thresholds are not configured in the database yet. Use stock levels and
            zero-stock counts here; automated reorder alerts need a future schema change (documented
            in INV-OPS-01).
          </Callout>
        ) : null}
      </ContentSection>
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
          empty="No stock at any location yet. Record opening stock or receive a purchase order."
        />
        <DataPanel
          title="Stock movements"
          className="mt-0"
          result={movements}
          columns={["created_at", "movement_kind", "quantity", "reason"]}
        />
        <DataPanel
          title="Count variances"
          className="mt-0"
          result={variances}
          columns={["item_name", "location_name", "counted_quantity", "on_hand_quantity", "variance_quantity", "reason"]}
          empty="Every recent count matches on-hand at count time."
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
          {adjust && (
            <ApiForm
              title="Record opening stock"
              description="Increases stock at one location. Use at pilot start or when a new item is introduced."
              endpoint="/api/bomi/business-control/inventory/stock-movements"
              nodes={nodes}
              hidden={{ kind: "adjustment" }}
              confirmBeforeSubmit={stockConfirm}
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
                  label: "Opening quantity",
                  required: true,
                  type: "number",
                  min: "0.0001",
                  step: "0.0001",
                },
                {
                  name: "destinationLocationId",
                  label: "Location",
                  required: true,
                  type: "entity",
                  entityOptions: locOpts,
                },
                {
                  name: "reason",
                  label: "Provenance",
                  required: true,
                  type: "textarea",
                  defaultValue: "Opening stock — ",
                },
              ]}
              submitLabel="Record opening stock"
            />
          )}
          {move && (
            <ApiForm
              title="Move or issue stock"
              endpoint="/api/bomi/business-control/inventory/stock-movements"
              nodes={nodes}
              confirmBeforeSubmit={stockConfirm}
              fields={[
                {
                  name: "kind",
                  label: "Movement",
                  type: "select",
                  options: ["transfer", "issue"],
                  help: "Issue removes stock (e.g. wastage) from a location.",
                },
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
                  label: "From location",
                  type: "entity",
                  entityOptions: locOpts,
                },
                {
                  name: "destinationLocationId",
                  label: "To location (transfer only)",
                  type: "entity",
                  entityOptions: locOpts,
                },
                { name: "reason", label: "Reason", required: true, type: "textarea" },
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
              confirmBeforeSubmit={stockConfirm}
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
              description="Stores counted quantity beside on-hand at count time. Post an adjustment if stock must change."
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