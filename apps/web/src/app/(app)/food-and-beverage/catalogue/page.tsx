import { loadFbWorkspace } from "../../../../lib/fb-workspace.server";
import { FbPageIntro } from "../../../../components/fb/FbPageIntro";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function FbCataloguePage() {
  const ws = await loadFbWorkspace();
  return (
    <main>
      <FbPageIntro
        title="Catalogue"
        description="Configure sellable products, ingredient recipes, and menus. Stock links use the shared inventory register — human-readable names appear in tables and pickers."
      />
      {!ws.catalogue ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          food_and_beverage.manage_catalogue is required at an organisational node to edit catalogue
          records.
        </p>
      ) : null}
      <DataTable
        title="Products"
        result={ws.display.products}
        columns={[
          { key: "name", label: "Product" },
          { key: "inventory_item_id", label: "Stock item ref" },
          { key: "scope_type", label: "Scope" },
        ]}
        testId="fb-products-table"
      />
      <DataTable
        title="Recipe lines"
        result={ws.display.recipes}
        columns={[
          { key: "product_label", label: "Product" },
          { key: "ingredient_label", label: "Ingredient" },
          { key: "quantity", label: "Qty" },
        ]}
        testId="fb-recipes-table"
      />
      <DataTable
        title="Menus"
        result={ws.menus}
        columns={[{ key: "name", label: "Menu" }, { key: "scope_type", label: "Scope" }]}
        testId="fb-menus-table"
      />
      <DataTable
        title="Menu products"
        result={ws.display.menuProducts}
        columns={[
          { key: "menu_label", label: "Menu" },
          { key: "product_label", label: "Product" },
        ]}
        testId="fb-menu-products-table"
      />
      {ws.catalogue && (
        <>
          <ApiForm
            title="Add product"
            endpoint="/api/bomi/food-and-beverage/products"
            nodes={ws.nodes}
            fields={[
              { name: "name", label: "Product name", required: true },
              {
                name: "inventoryItemId",
                label: "Linked stock item",
                type: "remoteEntity",
                remoteListKind: "inventory-items",
              },
            ]}
            submitLabel="Add product"
            testId="form-fb-add-product"
          />
          <ApiForm
            title="Add recipe line"
            endpoint="/api/bomi/food-and-beverage/recipe-lines"
            nodes={ws.nodes}
            fields={[
              {
                name: "productId",
                label: "Product",
                required: true,
                type: "remoteEntity",
                remoteListKind: "fb-products",
              },
              {
                name: "itemId",
                label: "Ingredient",
                required: true,
                type: "remoteEntity",
                remoteListKind: "inventory-items",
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
            submitLabel="Add recipe line"
          />
          <ApiForm
            title="Add menu"
            endpoint="/api/bomi/food-and-beverage/menus"
            nodes={ws.nodes}
            fields={[{ name: "name", label: "Menu name", required: true }]}
            submitLabel="Add menu"
          />
          <ApiForm
            title="Add menu product"
            endpoint="/api/bomi/food-and-beverage/menu-products"
            nodes={ws.nodes}
            fields={[
              {
                name: "menuId",
                label: "Menu",
                required: true,
                type: "remoteEntity",
                remoteListKind: "fb-menus",
              },
              {
                name: "productId",
                label: "Product",
                required: true,
                type: "remoteEntity",
                remoteListKind: "fb-products",
              },
            ]}
            submitLabel="Add to menu"
          />
        </>
      )}
    </main>
  );
}