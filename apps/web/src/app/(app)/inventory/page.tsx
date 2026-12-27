import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { inventoryItemsToOptions, locationsToOptions } from "../../../lib/entity-options";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import { ModuleIntelligencePanel } from "../../../components/intelligence/ModuleIntelligencePanel";
import { ContentSection } from "../../../components/ContentSection";
import { OperationalMetricGrid } from "../../../components/OperationalMetricGrid";
import { Callout } from "../../../components/Callout";
import { WriteAccessCallout } from "../../../components/WriteAccessCallout";
import {
  InventoryItemRegisterTable,
  InventoryLocationRegisterTable,
} from "../../../components/inventory/InventoryRegisterTable";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

function archivedQuery(archived: boolean) {
  return archived ? "?archived=true" : "";
}

export default async function InventoryWorkspace({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const itemsArchived = sp.items === "archive";
  const locationsArchived = sp.locations === "archive";

  const [
    nodes,
    ps,
    items,
    activeItemsRes,
    locations,
    activeLocationsRes,
    levels,
    movements,
    counts,
    summary,
    variances,
    insights,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>(`/api/v1/operational/inventory/items${archivedQuery(itemsArchived)}`),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
    apiGet<JsonRecord[]>(
      `/api/v1/operational/inventory/locations${archivedQuery(locationsArchived)}`,
    ),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/stock-levels"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/movements"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/counts"),
    apiGet<JsonRecord>("/api/v1/operational/inventory/operational-summary"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/count-variances"),
    itemsArchived
      ? Promise.resolve({ ok: true as const, data: [] as JsonRecord[] })
      : apiGet<JsonRecord[]>("/api/v1/operational/inventory/item-insights"),
  ]);
  const p = ps.ok ? ps.data : [];
  const itemOpts = activeItemsRes.ok ? inventoryItemsToOptions(activeItemsRes.data) : [];
  const locOpts = activeLocationsRes.ok ? locationsToOptions(activeLocationsRes.data) : [];
  const manage = canAny(p, "inventory.manage", nodes);
  const move = canAny(p, "inventory.move", nodes);
  const adjust = canAny(p, "inventory.adjust", nodes);
  const count = canAny(p, "inventory.count", nodes);
  const canWrite = manage || move || adjust || count;

  const itemLabels = items.ok ? labelMap(items.data, "id", ["name", "sku"]) : new Map();
  const locLabels = locations.ok ? labelMap(locations.data, "id", ["name"]) : new Map();
  const insightByItemId = new Map(
    (insights.ok ? insights.data : []).map((row) => [String(row.item_id), row]),
  );
  const movementsDisplay = movements.ok
    ? enrichRowLabels(movements.data, [
        { sourceKey: "item_id", targetKey: "item_label", lookup: itemLabels },
        { sourceKey: "source_location_id", targetKey: "source_label", lookup: locLabels },
        { sourceKey: "destination_location_id", targetKey: "destination_label", lookup: locLabels },
      ])
    : [];
  const countsDisplay = counts.ok
    ? enrichRowLabels(counts.data, [
        { sourceKey: "item_id", targetKey: "item_label", lookup: itemLabels },
        { sourceKey: "location_id", targetKey: "location_label", lookup: locLabels },
      ])
    : [];

  const activeItemIds = new Set(
    activeItemsRes.ok ? activeItemsRes.data.map((row) => String(row.id ?? "")) : [],
  );
  const activeLocationIds = new Set(
    activeLocationsRes.ok ? activeLocationsRes.data.map((row) => String(row.id ?? "")) : [],
  );
  const stockLevelsResult = levels.ok
    ? {
        ok: true as const,
        data: levels.data.filter(
          (row) =>
            activeItemIds.has(String(row.item_id ?? "")) &&
            activeLocationIds.has(String(row.location_id ?? "")),
        ),
      }
    : levels;

  const stockConfirm =
    "This will change stock on hand. Confirm the item, location, and quantity are correct.";
  const formButton = { variant: "text" as const };

  return (
    <main>
      <PageHeader
        title="Inventory"
        description="Know what you hold, where it sits, and how it has moved. Quantities come from posted movements – edit items and locations here; change stock with receipts, issues, and adjustments."
      />
      <ModuleIntelligencePanel moduleKey="inventory" nodes={nodes} permissions={p} />
      <ContentSection title="Operational snapshot">
        <OperationalMetricGrid result={summary} />
        {summary.ok && summary.data.reorderThresholdSupported === false ? (
          <Callout tone="info" title="Usage at a glance">
            The stock items table shows total on-hand plus issues and inbound movement in the last
            30 days. Low-stock alerts still need a future reorder-threshold setting (INV-OPS-01).
          </Callout>
        ) : null}
      </ContentSection>
      <ContentSection title="Registers">
        <InventoryItemRegisterTable
          className="mt-0"
          itemsArchived={itemsArchived}
          locationsArchived={locationsArchived}
          title="Stock items"
          description={
            itemsArchived
              ? "Items removed from active pickers and procurement lists. Restore to use again."
              : "Products and materials you track. On-hand totals sum every location; 30-day columns help spot fast movers and recent receipts. Edit and archive need inventory.manage at the same scope as the item."
          }
          rows={items.ok ? items.data : []}
          insightByItemId={insightByItemId}
          nodes={nodes}
          canManage={manage}
          archivedView={itemsArchived}
          testId="table-Stock items"
          empty={
            itemsArchived
              ? "No archived stock items."
              : "No stock items yet. Add one to start receiving and moving stock."
          }
          create={
            manage && !itemsArchived
              ? {
                  ...formButton,
                  label: "Add stock item",
                  form: (
                    <ApiForm
                      title="Add stock item"
                      endpoint="/api/bomi/business-control/inventory/items"
                      nodes={nodes}
                      fields={[
                        {
                          name: "name",
                          label: "Item name",
                          required: true,
                          placeholder: "e.g. Bread flour",
                        },
                        {
                          name: "sku",
                          label: "SKU / short code",
                          placeholder: "Optional, e.g. FLR-01",
                        },
                      ]}
                      submitLabel="Add item"
                    />
                  ),
                }
              : undefined
          }
        />
        <InventoryLocationRegisterTable
          itemsArchived={itemsArchived}
          locationsArchived={locationsArchived}
          title="Locations"
          description={
            locationsArchived
              ? "Storage places no longer used for new movements. Restore if you need them again."
              : "Stores, fridges, and other places where quantity is held. Edit and archive need inventory.manage at the same scope as the location."
          }
          rows={locations.ok ? locations.data : []}
          nodes={nodes}
          canManage={manage}
          archivedView={locationsArchived}
          testId="table-Locations"
          empty={
            locationsArchived
              ? "No archived locations."
              : "No locations yet. Add a receive location before goods receipts or opening stock."
          }
          create={
            manage && !locationsArchived
              ? {
                  ...formButton,
                  label: "Add location",
                  form: (
                    <ApiForm
                      title="Add stock location"
                      endpoint="/api/bomi/business-control/inventory/locations"
                      nodes={nodes}
                      fields={[
                        {
                          name: "name",
                          label: "Location name",
                          required: true,
                          placeholder: "e.g. Main store",
                        },
                      ]}
                      submitLabel="Add location"
                    />
                  ),
                }
              : undefined
          }
        />
      </ContentSection>
      <ContentSection title="Balances & activity">
        <DataPanel
          title="Stock levels"
          description="On-hand quantity for each active item at each active location – calculated from every movement posted so far. Archived registers are hidden until restored."
          className="mt-0"
          result={stockLevelsResult}
          columns={["item_name", "location_name", "on_hand_quantity", "scope_type"]}
          empty="No stock at any location yet. Record opening stock or receive a purchase order."
          create={
            adjust
              ? {
                  ...formButton,
                  label: "Opening stock",
                  form: (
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
                          defaultValue: "Opening stock – ",
                        },
                      ]}
                      submitLabel="Record opening stock"
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Stock movements"
          description="Permanent history of receipts, transfers, issues, and adjustments. Nothing here is deleted."
          className="mt-0"
          create={
            move
              ? {
                  ...formButton,
                  label: "Move or issue stock",
                  form: (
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
                  ),
                }
              : undefined
          }
          result={movements.ok ? { ok: true as const, data: movementsDisplay } : movements}
          columns={[
            "created_at",
            "movement_kind",
            "item_label",
            "quantity",
            "source_label",
            "destination_label",
            "reason",
          ]}
        />
        <DataPanel
          title="Count variances"
          description="Physical counts that did not match system on-hand at count time – use Adjust stock when quantity must change."
          className="mt-0"
          result={variances}
          columns={[
            "item_name",
            "location_name",
            "counted_quantity",
            "on_hand_quantity",
            "variance_quantity",
            "reason",
          ]}
          empty="Every recent count matches on-hand at count time."
          create={
            adjust
              ? {
                  ...formButton,
                  label: "Adjust stock",
                  form: (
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
                        {
                          name: "reason",
                          label: "Adjustment reason",
                          required: true,
                          type: "textarea",
                        },
                      ]}
                      submitLabel="Record adjustment"
                    />
                  ),
                }
              : undefined
          }
        />
        <DataPanel
          title="Inventory counts"
          description="Recorded spot-checks: what was counted versus what the system thought was on hand."
          className="mt-0"
          create={
            count
              ? {
                  ...formButton,
                  label: "Record stock count",
                  form: (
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
                        {
                          name: "reason",
                          label: "Count reason / source",
                          required: true,
                          type: "textarea",
                        },
                      ]}
                      submitLabel="Record count"
                      testId="form-inventory-count"
                    />
                  ),
                }
              : undefined
          }
          result={counts.ok ? { ok: true as const, data: countsDisplay } : counts}
          columns={[
            "item_label",
            "location_label",
            "counted_quantity",
            "on_hand_quantity",
            "reason",
            "created_at",
          ]}
        />
      </ContentSection>
      {!canWrite ? (
        <WriteAccessCallout>
          You can browse stock levels and movement history when read access is granted. To add
          items, move stock, or record counts, ask an administrator for inventory permissions in{" "}
          <Link href="/management/access" className="font-medium text-[var(--bomi-copper)]">
            Access & permissions
          </Link>
          .
        </WriteAccessCallout>
      ) : null}
    </main>
  );
}
