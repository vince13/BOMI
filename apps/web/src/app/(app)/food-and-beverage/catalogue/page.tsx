import { loadFbWorkspace } from "../../../../lib/fb-workspace.server";
import { FbPageIntro } from "../../../../components/fb/FbPageIntro";
import { FbContentSection } from "../../../../components/fb/FbContentSection";
import { FbRecordPanel } from "../../../../components/fb/FbRecordPanel";
import { DataTable } from "../../../../components/DataTable";
import { ApiForm } from "../../../../components/ApiForm";
import { Callout } from "../../../../components/Callout";

export const dynamic = "force-dynamic";

export default async function FbCataloguePage() {
  const ws = await loadFbWorkspace();
  return (
    <main>
      <FbPageIntro
        title="Catalogue"
        description="Set up what you sell: products, recipe ingredients, and menus. Stock links use the shared inventory register."
      />
      {!ws.catalogue ? (
        <Callout tone="warn" title="Catalogue is read-only">
          <code className="text-xs">food_and_beverage.manage_catalogue</code> is required at an
          organisational node to add or change records.
        </Callout>
      ) : null}
      <FbContentSection title="Products & recipes">
        <DataTable
          title="Products"
          className="mt-0"
          result={ws.display.products}
          columns={[
            { key: "name", label: "Product" },
            { key: "inventory_item_id", label: "Stock item ref" },
            { key: "scope_type", label: "Scope" },
          ]}
          empty="No products yet. Add your first sellable item below."
          testId="fb-products-table"
        />
        <DataTable
          title="Recipe lines"
          className="mt-0"
          result={ws.display.recipes}
          columns={[
            { key: "product_label", label: "Product" },
            { key: "ingredient_label", label: "Ingredient" },
            { key: "quantity", label: "Qty" },
          ]}
          empty="No recipe lines yet. Link products to ingredients below."
          testId="fb-recipes-table"
        />
      </FbContentSection>
      <FbContentSection title="Menus">
        <DataTable
          title="Menus"
          className="mt-0"
          result={ws.menus}
          columns={[{ key: "name", label: "Menu" }, { key: "scope_type", label: "Scope" }]}
          empty="No menus configured yet."
          testId="fb-menus-table"
        />
        <DataTable
          title="Menu products"
          className="mt-0"
          result={ws.display.menuProducts}
          columns={[
            { key: "menu_label", label: "Menu" },
            { key: "product_label", label: "Product" },
          ]}
          empty="Add products to a menu using the form below."
          testId="fb-menu-products-table"
        />
      </FbContentSection>
      {ws.catalogue && (
        <FbRecordPanel
          description="Names and quantities are saved at the scope you select."
          className="mt-10"
        >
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
        </FbRecordPanel>
      )}
    </main>
  );
}