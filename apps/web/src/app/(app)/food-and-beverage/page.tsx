import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import {
  inventoryItemsToOptions,
  evidenceToOptions,
  ledgerAccountsToOptions,
  locationsToOptions,
  menusToOptions,
  productsToOptions,
  serviceOrdersToOptions,
} from "../../../lib/entity-options";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { JournalForm } from "../../../components/JournalForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function FoodBeverageWorkspace() {
  const [
    nodes,
    ps,
    products,
    recipes,
    menus,
    menuProducts,
    orders,
    orderLines,
    production,
    consumptions,
    waste,
    settlements,
    items,
    locations,
    accounts,
    evidence,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/products"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/recipe-lines"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/menus"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/menu-products"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/service-orders"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/service-lines"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/production"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/production-consumptions"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/waste"),
    apiGet<JsonRecord[]>("/api/v1/operational/fb/settlements"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/items"),
    apiGet<JsonRecord[]>("/api/v1/operational/inventory/locations"),
    apiGet<JsonRecord[]>("/api/v1/operational/finance/ledger-accounts"),
    apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
  ]);
  const p = ps.ok ? ps.data : [];
  const productOpts = products.ok ? productsToOptions(products.data) : [];
  const itemOpts = items.ok ? inventoryItemsToOptions(items.data) : [];
  const menuOpts = menus.ok ? menusToOptions(menus.data) : [];
  const locOpts = locations.ok ? locationsToOptions(locations.data) : [];
  const orderOpts = orders.ok ? serviceOrdersToOptions(orders.data) : [];
  const accountOpts = accounts.ok ? ledgerAccountsToOptions(accounts.data) : [];
  const evidenceOpts = evidence.ok ? evidenceToOptions(evidence.data) : [];
  const catalogue = canAny(p, "food_and_beverage.manage_catalogue", nodes);
  const service = canAny(p, "food_and_beverage.record_service", nodes);
  const productionAllowed =
    canAny(p, "food_and_beverage.manage_production", nodes) &&
    canAny(p, "inventory.move", nodes) &&
    canAny(p, "inventory.adjust", nodes);
  const wasteAllowed =
    canAny(p, "food_and_beverage.record_waste", nodes) && canAny(p, "inventory.adjust", nodes);
  const settlementAllowed = service && canAny(p, "finance.post", nodes);
  return (
    <main>
      <PageHeader
        title="Food & Beverage"
        description="Operational products, recipes, menus, service, production, waste and shared-ledger settlement. No pricing/POS extension is implied; production and waste use shared inventory and settlement uses one ledger."
      />
      <DataPanel
        title="Products"
        result={products}
        columns={["name", "inventory_item_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Recipes"
        result={recipes}
        columns={["product_id", "item_id", "quantity", "scope_type", "scope_id"]}
      />
      <DataPanel title="Menus" result={menus} columns={["name", "scope_type", "scope_id"]} />
      <DataPanel
        title="Menu products"
        result={menuProducts}
        columns={["menu_id", "product_id", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Service orders"
        result={orders}
        columns={["description", "amount", "currency_code", "scope_type", "scope_id", "created_at"]}
      />
      <DataPanel
        title="Service order lines"
        result={orderLines}
        columns={["order_id", "product_id", "quantity", "scope_type", "scope_id"]}
      />
      <DataPanel
        title="Production"
        result={production}
        columns={[
          "product_id",
          "location_id",
          "yield_quantity",
          "output_movement_id",
          "created_at",
        ]}
      />
      <DataPanel
        title="Production consumptions"
        result={consumptions}
        columns={["batch_id", "item_id", "quantity", "movement_id"]}
      />
      <DataPanel
        title="Waste"
        result={waste}
        columns={["item_id", "location_id", "quantity", "reason", "movement_id", "created_at"]}
      />
      <DataPanel
        title="Service settlements / shared journal"
        result={settlements}
        columns={["order_id", "journal_id", "amount", "scope_type", "scope_id", "created_at"]}
      />
      {catalogue && (
        <ApiForm
          title="Add product"
          endpoint="/api/bomi/food-and-beverage/products"
          nodes={nodes}
          fields={[
            { name: "name", label: "Product name", required: true },
            {
              name: "inventoryItemId",
              label: "Linked stock item",
              type: "entity",
              entityOptions: itemOpts,
            },
          ]}
          submitLabel="Add product"
        />
      )}
      {catalogue && (
        <ApiForm
          title="Add recipe line"
          endpoint="/api/bomi/food-and-beverage/recipe-lines"
          nodes={nodes}
          fields={[
            {
              name: "productId",
              label: "Product",
              required: true,
              type: "entity",
              entityOptions: productOpts,
            },
            {
              name: "itemId",
              label: "Ingredient item",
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
          ]}
          submitLabel="Add recipe"
        />
      )}
      {catalogue && (
        <ApiForm
          title="Add menu"
          endpoint="/api/bomi/food-and-beverage/menus"
          nodes={nodes}
          fields={[{ name: "name", label: "Menu name", required: true }]}
          submitLabel="Add menu"
        />
      )}
      {catalogue && (
        <ApiForm
          title="Add menu product"
          endpoint="/api/bomi/food-and-beverage/menu-products"
          nodes={nodes}
          fields={[
            {
              name: "menuId",
              label: "Menu",
              required: true,
              type: "entity",
              entityOptions: menuOpts,
            },
            {
              name: "productId",
              label: "Product",
              required: true,
              type: "entity",
              entityOptions: productOpts,
            },
          ]}
          submitLabel="Add to menu"
        />
      )}
      {service && (
        <ApiForm
          title="Create service order"
          endpoint="/api/bomi/food-and-beverage/service-orders"
          nodes={nodes}
          fields={[
            { name: "description", label: "Description", required: true },
            {
              name: "amount",
              label: "Amount",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            { name: "currencyCode", label: "Currency", required: true },
            {
              name: "evidenceObjectId",
              label: "Supporting evidence (optional)",
              type: "entity",
              entityOptions: evidenceOpts,
              help:
                evidenceOpts.length > 0
                  ? "Select evidence metadata. Direct upload will use R2 presign when Workstream B HTTP is live."
                  : "No evidence records visible; optional field can be left empty.",
            },
          ]}
          submitLabel="Create order"
        />
      )}
      {service && (
        <ApiForm
          title="Add service order line"
          endpoint="/api/bomi/food-and-beverage/service-lines"
          nodes={nodes}
          fields={[
            {
              name: "orderId",
              label: "Service order",
              required: true,
              type: "entity",
              entityOptions: orderOpts,
            },
            {
              name: "productId",
              label: "Product",
              required: true,
              type: "entity",
              entityOptions: productOpts,
            },
            {
              name: "quantity",
              label: "Quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
          ]}
          submitLabel="Add order line"
        />
      )}
      {productionAllowed && (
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
        />
      )}
      {wasteAllowed && (
        <ApiForm
          title="Record waste"
          endpoint="/api/bomi/food-and-beverage/waste"
          nodes={nodes}
          fields={[
            {
              name: "itemId",
              label: "Inventory item",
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
              name: "quantity",
              label: "Waste quantity",
              required: true,
              type: "number",
              min: "0.0001",
              step: "0.0001",
            },
            { name: "reason", label: "Waste reason", required: true, type: "textarea" },
          ]}
          submitLabel="Record waste"
        />
      )}
      {settlementAllowed && (
        <JournalForm
          title="Settle service order through shared ledger"
          endpoint="/api/bomi/food-and-beverage/settlements"
          nodes={nodes}
          ordered
          orderedOrderOptions={orderOpts}
          ledgerAccountOptions={accountOpts}
        />
      )}
    </main>
  );
}