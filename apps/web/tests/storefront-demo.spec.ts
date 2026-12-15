import { expect, test } from "@playwright/test";

test.setTimeout(90_000);
test.describe.configure({ mode: "serial" });

test.describe("reusable storefront template (sample mode)", () => {
  test("browses, builds a bag, previews checkout and tracks the preview order", async ({
    page,
  }) => {
    await page.goto("/store/demo");
    await expect(
      page.getByRole("heading", { name: "Food with a little fire in it." }),
    ).toBeVisible();
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await expect(page.getByRole("heading", { name: "Smoked Jollof Rice" })).toBeVisible();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await expect(page.getByRole("heading", { name: "Your bag." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Order summary" })).toBeVisible();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await expect(page.getByRole("heading", { name: "Almost at the table." })).toBeVisible();
    await page.getByLabel("Full name").fill("Ada Guest");
    await page.getByLabel("Phone").fill("08000000000");
    await page.getByLabel("Street address").fill("12 Market Lane");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /Preview order/ }).click();
    await expect(page.getByRole("heading", { name: "Thank you, Ada." })).toBeVisible();
    await expect(page.getByText("Preview confirmation", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Track this order" }).click();
    await expect(page.getByText("Order tracking", { exact: true })).toBeVisible();
    await expect(page.getByText("Preview", { exact: true })).toBeVisible();
  });

  test("preview checkout never calls live commerce APIs or creates real quotes", async ({
    page,
    request,
  }) => {
    const liveApiCalls: string[] = [];
    page.on("request", (event) => {
      if (event.url().includes("/api/store/")) {
        liveApiCalls.push(`${event.method()} ${event.url()}`);
      }
    });
    await page.goto("/store/demo");
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await expect(page.getByText(/no real order or payment is created/i)).toBeVisible();
    await page.getByLabel("Full name").fill("Ada Preview");
    await page.getByLabel("Phone").fill("08000000009");
    await page.getByLabel("Street address").fill("12 Market Lane");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /Preview order/ }).click();
    await expect(page.getByText("Preview confirmation", { exact: true })).toBeVisible();
    expect(liveApiCalls).toEqual([]);

    const quote = await request.post("/api/store/demo/quote", {
      data: {
        items: [],
        fulfilment: { method: "delivery", address: { recipientName: "x" } },
      },
    });
    expect(quote.status()).toBe(409);
    expect(await quote.json()).toMatchObject({ code: "demo_mode" });

    const order = await request.post("/api/store/demo/order", {
      data: { quoteId: "00000000-0000-4000-8000-000000000099" },
      headers: { "idempotency-key": "preview-order-check" },
    });
    expect(order.status()).toBe(409);
    expect(await order.json()).toMatchObject({ code: "demo_mode" });
  });

  test("keeps the template usable on a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/store/demo");
    await expect(page.getByRole("button", { name: "Open bag, 0 items" })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile storefront" })).toBeVisible();
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await expect(page.getByRole("heading", { name: "Smoked Jollof Rice" })).toBeVisible();
  });
});

test.describe("storefront setup studio (sample mode)", () => {
  test("shows overview, catalogue, delivery and appearance sections", async ({ page }) => {
    await page.goto("/storefront-studio");
    await expect(page.getByRole("heading", { name: "Aroma & Fire" })).toBeVisible();
    await expect(page.getByText("5 of 6 ready")).toBeVisible();
    await page.goto("/storefront-studio?section=catalogue");
    await expect(page.getByRole("heading", { name: "The menu customers see." })).toBeVisible();
    await expect(page.getByText("Smoked Jollof Rice").first()).toBeVisible();
    await page.goto("/storefront-studio?section=delivery");
    await expect(
      page.getByRole("heading", { name: "Make it easy to get your food." }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Abakaliki central" })).toBeVisible();
    await page.goto("/storefront-studio?section=appearance");
    await expect(page.getByRole("heading", { name: "Editorial Warm." })).toBeVisible();
    await page.goto("/storefront-studio?section=preview");
    await expect(page.getByText("Storefront preview — not yet published")).toBeVisible();
  });
});
