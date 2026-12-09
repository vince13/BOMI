import { loadFbWorkspace } from "../../../../lib/fb-workspace.server";
import { locationsToOptions, productsToOptions } from "../../../../lib/entity-options";
import { FbPageIntro } from "../../../../components/fb/FbPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function FbKitchenPage() {
  const ws = await loadFbWorkspace();
  const productOpts = ws.products.ok ? productsToOptions(ws.products.data) : [];
  const locOpts = ws.locations.ok ? locationsToOptions(ws.locations.data) : [];

  return (
    <main>
      <FbPageIntro
        title="Kitchen"
        description="Record production batches and waste against shared inventory. Movements are created on the server — inventory permissions are enforced with kitchen operations."
      />
      <DataTable
        title="Production batches"
        result={ws.display.production}
        columns={[
          { key: "product_label", label: "Product" },
          { key: "location_label", label: "Location" },
          { key: "yield_quantity", label: "Yield" },
          { key: "created_at", label: "Recorded" },
        ]}
        testId="fb-production-table"
      />
      <DataTable
        title="Batch consumptions"
        result={ws.display.consumptions}
        columns={[
          { key: "ingredient_label", label: "Ingredient" },
          { key: "quantity", label: "Qty" },
        ]}
      />
      <DataTable
        title="Waste"
        result={ws.display.waste}
        columns={[
          { key: "item_label", label: "Item" },
          { key: "location_label", label: "Location" },
          { key: "quantity", label: "Qty" },
          { key: "reason", label: "Reason" },
        ]}
        testId="fb-waste-table"
      />
      {!ws.productionAllowed && !ws.wasteAllowed ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          Kitchen write operations require production and/or waste permissions plus inventory
          adjust/move at the same scope.
        </p>
      ) : null}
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
    </main>
  );
}