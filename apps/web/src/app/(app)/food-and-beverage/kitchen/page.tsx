import { loadFbWorkspace } from "../../../../lib/fb-workspace.server";
import { locationsToOptions, productsToOptions } from "../../../../lib/entity-options";
import { FbPageIntro } from "../../../../components/fb/FbPageIntro";
import { FbContentSection } from "../../../../components/fb/FbContentSection";
import { FbRecordPanel } from "../../../../components/fb/FbRecordPanel";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";
import { Callout } from "../../../../components/Callout";
import { StickyRecordJump } from "../../../../components/StickyRecordJump";

export const dynamic = "force-dynamic";

export default async function FbKitchenPage() {
  const ws = await loadFbWorkspace();
  const productOpts = ws.products.ok ? productsToOptions(ws.products.data) : [];
  const locOpts = ws.locations.ok ? locationsToOptions(ws.locations.data) : [];

  const canRecord = ws.productionAllowed || ws.wasteAllowed;

  return (
    <main className={canRecord ? "pb-24 lg:pb-0" : undefined}>
      <FbPageIntro
        title="Kitchen"
        description="Log production and waste against shared inventory. Stock movements are created on the server when you save."
      />
      {!ws.productionAllowed && !ws.wasteAllowed ? (
        <Callout tone="warn" title="Kitchen writes not available">
          Production or waste permissions are needed, plus inventory adjust/move at the same scope.
        </Callout>
      ) : null}
      <FbContentSection
        title="Production"
        description="Batches and ingredient usage linked to products and locations."
      >
        <DataTable
          title="Production batches"
          className="mt-0"
          result={ws.display.production}
          columns={[
            { key: "product_label", label: "Product" },
            { key: "location_label", label: "Location" },
            { key: "yield_quantity", label: "Yield" },
            { key: "created_at", label: "Recorded" },
          ]}
          empty="No production batches yet. Record one below when authorised."
          testId="fb-production-table"
        />
        <DataTable
          title="Batch consumptions"
          className="mt-0"
          result={ws.display.consumptions}
          columns={[
            { key: "ingredient_label", label: "Ingredient" },
            { key: "quantity", label: "Qty" },
          ]}
          empty="Consumptions appear when production records cite recipe ingredients."
        />
      </FbContentSection>
      <FbContentSection title="Waste">
        <DataTable
          title="Waste events"
          className="mt-0"
          result={ws.display.waste}
          columns={[
            { key: "item_label", label: "Item" },
            { key: "location_label", label: "Location" },
            { key: "quantity", label: "Qty" },
            { key: "reason", label: "Reason" },
          ]}
          empty="No waste recorded yet."
          testId="fb-waste-table"
        />
      </FbContentSection>
      {(ws.productionAllowed || ws.wasteAllowed) && (
        <FbRecordPanel description="Choose product, location, and quantities carefully — inventory updates immediately.">
          {ws.productionAllowed && (
            <ApiForm
              title="Record production"
              endpoint="/api/bomi/food-and-beverage/production"
              scope={false}
              fields={[
                {
                  name: "productId",
                  label: "Product",
                  required: true,
                  type: "entity",
                  entityOptions: productOpts,
                },
                {
                  name: "locationId",
                  label: "Production location",
                  required: true,
                  type: "entity",
                  entityOptions: locOpts,
                },
                {
                  name: "yieldQuantity",
                  label: "Yield quantity",
                  required: true,
                  type: "number",
                  min: "0.0001",
                  step: "0.0001",
                },
              ]}
              submitLabel="Record production"
              testId="form-fb-production"
            />
          )}
          {ws.wasteAllowed && (
            <ApiForm
              title="Record waste"
              endpoint="/api/bomi/food-and-beverage/waste"
              nodes={ws.nodes}
              fields={[
                {
                  name: "itemId",
                  label: "Inventory item",
                  required: true,
                  type: "remoteEntity",
                  remoteListKind: "inventory-items",
                },
                {
                  name: "locationId",
                  label: "Location",
                  required: true,
                  type: "remoteEntity",
                  remoteListKind: "inventory-locations",
                },
                {
                  name: "quantity",
                  label: "Waste quantity",
                  required: true,
                  type: "number",
                  min: "0.0001",
                  step: "0.0001",
                },
                { name: "reason", label: "Reason", required: true, type: "textarea" },
              ]}
              submitLabel="Record waste"
            />
          )}
        </FbRecordPanel>
      )}
      {canRecord ? <StickyRecordJump label="Record production or waste" /> : null}
    </main>
  );
}