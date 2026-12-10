import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import {
  fbProductionSchema,
  fbServiceLineSchema,
  fbSettlementSchema,
  fbWasteSchema,
  financeInvoiceSchema,
  financeJournalLineSchema,
  goodsReceiptSchema,
  inventoryItemSchema,
  postFinanceJournalSchema,
  stockMovementSchema,
} from "@bomi/validation";
import request from "supertest";
import { createServer } from "../src/main";

const secret = "business-control-food-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const subject = "44444444-4444-4444-8444-444444444444";
const scopeId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const uuid = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const scope = { scopeType: "business", scopeId };

function token(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

describe("Business-Control and Food & Beverage API contracts", () => {
  let app: INestApplication;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    process.env = oldEnv;
  });

  it("registers all operational POST routes as OpenAPI 201 endpoints", async () => {
    const response = await request(app.getHttpServer()).get("/docs-json").expect(200);
    const paths = response.body.paths as Record<
      string,
      { post?: { responses?: Record<string, unknown> } }
    >;
    const expected = [
      "/api/v1/business-control/finance/ledger-accounts",
      "/api/v1/business-control/finance/journals",
      "/api/v1/business-control/finance/invoices",
      "/api/v1/business-control/finance/payments",
      "/api/v1/business-control/procurement/invoice-matches",
      "/api/v1/business-control/inventory/counts",
      "/api/v1/operational/reporting/exceptions",
      "/api/v1/operational/reporting/exceptions/{id}/reviews",
      "/api/v1/business-control/procurement/suppliers",
      "/api/v1/business-control/procurement/requisitions",
      "/api/v1/business-control/procurement/orders",
      "/api/v1/business-control/procurement/goods-receipts",
      "/api/v1/business-control/procurement/orders/{id}/receipt",
      "/api/v1/business-control/inventory/items",
      "/api/v1/business-control/inventory/locations",
      "/api/v1/business-control/inventory/stock-movements",
      "/api/v1/business-control/assets",
      "/api/v1/food-and-beverage/products",
      "/api/v1/food-and-beverage/recipe-lines",
      "/api/v1/food-and-beverage/menus",
      "/api/v1/food-and-beverage/menu-products",
      "/api/v1/food-and-beverage/service-orders",
      "/api/v1/food-and-beverage/service-lines",
      "/api/v1/food-and-beverage/production",
      "/api/v1/food-and-beverage/waste",
      "/api/v1/food-and-beverage/settlements",
    ];
    for (const path of expected) {
      expect(paths[path]?.post?.responses).toHaveProperty("201");
    }
  });

  it("rejects malformed, unknown and client-controlled identity fields before database work", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/business-control/inventory/items")
      .set("authorization", `Bearer ${token()}`)
      .set("x-tenant-id", scopeId)
      .send({
        name: "Item",
        ...scope,
        tenantId: scopeId,
        ownerUserAccountId: subject,
        actor: subject,
      })
      .expect(400);
    await request(app.getHttpServer())
      .post("/api/v1/food-and-beverage/production")
      .set("authorization", `Bearer ${token()}`)
      .set("x-tenant-id", scopeId)
      .send({ productId: uuid, locationId: uuid, yieldQuantity: "0", actor: subject })
      .expect(400);
  });

  it("uses strict decimal strings, exact scopes, minimum journal lines and no receipt-only stock shortcut", () => {
    expect(inventoryItemSchema.safeParse({ name: "Item", ...scope }).success).toBe(true);
    expect(
      inventoryItemSchema.safeParse({ name: "Item", ...scope, tenantId: scopeId }).success,
    ).toBe(false);
    expect(
      inventoryItemSchema.safeParse({ name: "Item", scopeType: "tenant", scopeId: null }).success,
    ).toBe(false);

    const account = uuid;
    expect(
      financeJournalLineSchema.safeParse({ accountId: account, debit: "1.0001", credit: "0" })
        .success,
    ).toBe(true);
    expect(
      financeJournalLineSchema.safeParse({ accountId: account, debit: "-1", credit: "0" }).success,
    ).toBe(false);
    expect(
      financeJournalLineSchema.safeParse({ accountId: account, debit: 1, credit: 0 }).success,
    ).toBe(false);
    expect(
      postFinanceJournalSchema.safeParse({
        ...scope,
        currencyCode: "usd",
        lines: [{ accountId: account, debit: "1", credit: "0" }],
      }).success,
    ).toBe(false);
    expect(
      postFinanceJournalSchema.safeParse({
        ...scope,
        currencyCode: "usd",
        lines: [
          { accountId: account, debit: "1", credit: "0" },
          { accountId: account, debit: "0", credit: "1" },
        ],
      }),
    ).toMatchObject({ success: true, data: { currencyCode: "USD" } });
    expect(
      financeInvoiceSchema.safeParse({
        amount: "0",
        currencyCode: "USD",
        description: "x",
        ...scope,
      }).success,
    ).toBe(false);
    expect(
      financeInvoiceSchema.safeParse({
        amount: "1.00",
        currencyCode: "USD",
        description: "x",
        ...scope,
        ownerUserAccountId: subject,
      }).success,
    ).toBe(false);

    expect(
      stockMovementSchema.safeParse({ ...scope, itemId: uuid, kind: "receipt", quantity: "1" })
        .success,
    ).toBe(false);
    expect(
      stockMovementSchema.safeParse({
        ...scope,
        itemId: uuid,
        kind: "adjustment",
        quantity: "1",
        destinationLocationId: uuid,
      }).success,
    ).toBe(true);
    expect(
      stockMovementSchema.safeParse({
        ...scope,
        itemId: uuid,
        kind: "issue",
        quantity: "1",
        sourceLocationId: uuid,
        sourceUserAccountId: subject,
      }).success,
    ).toBe(false);
    expect(
      goodsReceiptSchema.safeParse({ orderId: uuid, locationId: uuid, quantity: "999999" }).success,
    ).toBe(false);
    expect(
      fbProductionSchema.safeParse({
        productId: uuid,
        locationId: uuid,
        yieldQuantity: "1.0001",
        actor: subject,
      }).success,
    ).toBe(false);
    expect(
      fbServiceLineSchema.safeParse({ orderId: uuid, productId: uuid, quantity: "1", ...scope })
        .success,
    ).toBe(true);
    expect(
      fbWasteSchema.safeParse({
        ...scope,
        itemId: uuid,
        locationId: uuid,
        quantity: "1",
        reason: "spoilage",
        productionBatchId: uuid,
      }).success,
    ).toBe(false);
    expect(
      fbSettlementSchema.safeParse({
        orderId: uuid,
        currencyCode: "USD",
        lines: [
          { accountId: uuid, debit: "1", credit: "0" },
          { accountId: uuid, debit: "0", credit: "1" },
        ],
        submittedBy: subject,
      }).success,
    ).toBe(false);
  });
});
