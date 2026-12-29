/** Mock API only — not Slice 4 acceptance evidence. See forms-slice4-integrated.spec.ts + HTTP DB spec. */
import { test, expect } from "@playwright/test";

const supplierId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const itemId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const scopeId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

test.describe("slice 4 purchase order workbench", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("shows entity selectors and blocks submit without IDs", async ({ page }) => {
    await page.route("**/api/bomi/forms/**", async (route) => {
      const url = route.request().url();
      if (url.endsWith("/templates")) {
        return route.fulfill({
          json: [
            {
              id: "1",
              code: "purchase_order",
              version: 1,
              title: "Purchase order",
              schema: {
                sections: [
                  {
                    key: "header",
                    title: "Order",
                    fields: [
                      { key: "supplier", label: "Supplier", required: true },
                      { key: "orderDate", label: "Order date", type: "date", required: true },
                    ],
                  },
                  {
                    key: "items",
                    title: "Items",
                    type: "line_items",
                    columns: [
                      { key: "description", label: "Item", required: true },
                      { key: "qty", label: "Qty", type: "number", required: true },
                    ],
                  },
                ],
              },
            },
          ],
        });
      }
      if (/\/forms\/[^/]+$/.test(url) && route.request().method() === "GET") {
        return route.fulfill({
          json: {
            id: "form-1",
            template_code: "purchase_order",
            template_version: 1,
            scope_type: "business",
            scope_id: scopeId,
            status: "draft",
            revision: 1,
            data: { items: [{ description: "Rice", qty: "2" }], orderDate: "2026-12-20" },
            created_by: "user-a",
            channel: "internal",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        });
      }
      return route.fulfill({ status: 404, json: { message: "not mocked" } });
    });

    await page.route("**/api/bomi/operational/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.includes("procurement/suppliers")) {
        return route.fulfill({
          json: [{ id: supplierId, name: "Pilot supplier" }],
        });
      }
      if (path.includes("inventory/items")) {
        return route.fulfill({
          json: [{ id: itemId, name: "Rice", sku: "RICE" }],
        });
      }
      return route.fulfill({ json: [] });
    });

    await page.route("**/api/v1/**", async (route) => {
      return route.fulfill({ json: [] });
    });

    await page.goto("/forms/form-1");
    await expect(page.getByText("Supplier", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
    await page.getByPlaceholder("Search…").first().fill("Pilot");
    await page.getByRole("button", { name: /Pilot supplier/i }).click();
    await expect(page.getByText(/Selected: Pilot supplier/i)).toBeVisible();
  });
});