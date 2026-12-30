import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "f15f15f1-5f15-4f15-8f15-f15f15f15f00";
const business = "f15f15f1-5f15-4f15-8f15-f15f15f15f02";
const legalEntity = "f15f15f1-5f15-4f15-8f15-f15f15f15f01";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "33333333-3333-4333-8333-333333333333";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const secret = "implementation-015-http-pg-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const scope = { scopeType: "business", scopeId: business };

const grants = {
  finance_permission_grants: [
    "finance.read",
    "finance.manage_accounts",
    "finance.post",
    "finance.record_invoice",
    "finance.record_payment",
  ],
  procurement_permission_grants: [
    "procurement.read",
    "procurement.manage_suppliers",
    "procurement.request",
    "procurement.order",
    "procurement.receive",
    "procurement.match_invoice",
  ],
  inventory_permission_grants: [
    "inventory.read",
    "inventory.manage",
    "inventory.move",
    "inventory.adjust",
    "inventory.count",
  ],
  reporting_permission_grants: ["reporting.record_exception", "reporting.review_exception"],
  asset_permission_grants: ["asset.register"],
  fb_permission_grants: [
    "food_and_beverage.manage_catalogue",
    "food_and_beverage.manage_production",
    "food_and_beverage.record_service",
    "food_and_beverage.record_waste",
  ],
} as const;

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const authorizationA = () => `Bearer ${token(subjectA)}`;
const authorizationB = () => `Bearer ${token(subjectB)}`;

dbDescribe("IMPL-015 Business-Control and F&B HTTP APIs over disposable PostgreSQL", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed(admin);
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  function post(path: string, body: Record<string, unknown>, authorization = authorizationA()) {
    return request(app.getHttpServer())
      .post(path)
      .set("authorization", authorization)
      .set("x-tenant-id", tenant)
      .send(body);
  }

  it("records finance, procurement, inventory, asset and strict-error operations through authorised sessions", async () => {
    const accountA = await post("/api/v1/business-control/finance/ledger-accounts", {
      name: "Cash",
      code: "CASH",
      accountType: "asset",
      ...scope,
    }).expect(201);
    const accountB = await post("/api/v1/business-control/finance/ledger-accounts", {
      name: "Revenue",
      code: "REVENUE",
      accountType: "income",
      ...scope,
    }).expect(201);
    expect(accountA.body.id).toEqual(expect.any(String));
    expect(accountB.body.id).toEqual(expect.any(String));

    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Stock",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Store",
      ...scope,
    }).expect(201);

    const supplierContact = {
      address: "100 Supply Lane",
      phone: "08001112222",
      accountNumber: "9988776655",
      bank: "Ledger Bank",
    };
    await post("/api/v1/business-control/procurement/suppliers", {
      name: "Supplier",
      ...supplierContact,
      ...scope,
    }).expect(201);
    const supplier = await request(app.getHttpServer())
      .post("/api/v1/business-control/procurement/suppliers")
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .send({ name: "Supplier 2", ...supplierContact, ...scope })
      .expect(201);
    const requisition = await post("/api/v1/business-control/procurement/requisitions", {
      itemId: item.body.id,
      quantity: "1",
      description: "Restock",
      ...scope,
    }).expect(201);
    const suppliers = supplier.body;
    const order = await post("/api/v1/business-control/procurement/orders", {
      requisitionId: requisition.body.id,
      supplierId: suppliers.id,
      itemId: item.body.id,
      quantity: "1",
      ...scope,
    }).expect(201);
    const receipt = await post("/api/v1/business-control/procurement/goods-receipts", {
      orderId: order.body.id,
      locationId: location.body.id,
    }).expect(201);

    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "1",
      destinationLocationId: location.body.id,
      reason: "stocktake",
    }).expect(201);
    await post("/api/v1/business-control/assets", { name: "Oven", ...scope }).expect(201);
    const invoice = await post("/api/v1/business-control/finance/invoices", {
      amount: "1.00",
      currencyCode: "USD",
      description: "Supplier invoice",
      ...scope,
    }).expect(201);

    await post("/api/v1/business-control/finance/payments", {
      amount: "1.00",
      currencyCode: "USD",
      description: "Supplier payment",
      invoiceId: invoice.body.id,
      ...scope,
    }).expect(201);

    await post("/api/v1/business-control/procurement/invoice-matches", {
      receiptId: receipt.body.id,
      invoiceId: invoice.body.id,
      ...scope,
    }).expect(201);

    await post("/api/v1/business-control/inventory/counts", {
      itemId: item.body.id,
      locationId: location.body.id,
      countedQuantity: "1",
      reason: "Cycle count",
      ...scope,
    }).expect(201);

    const exception = await post("/api/v1/operational/reporting/exceptions", {
      sourceModule: "procurement",
      sourceKind: "procurement_order",
      sourceId: order.body.id,
      description: "Test exception",
      ...scope,
    }).expect(201);
    expect(exception.body.id).toEqual(expect.any(String));

    const unbalanced = await post("/api/v1/business-control/finance/journals", {
      ...scope,
      currencyCode: "USD",
      lines: [
        { accountId: accountA.body.id, debit: "1", credit: "0" },
        { accountId: accountB.body.id, debit: "0", credit: "2" },
      ],
    }).expect(400);
    expect(unbalanced.body.code).toBe("finance_journal_unbalanced");
    expect(JSON.stringify(unbalanced.body)).not.toMatch(/SELECT|INSERT|postgresql|password/i);

    const journal = await post("/api/v1/business-control/finance/journals", {
      ...scope,
      currencyCode: "USD",
      lines: [
        { accountId: accountA.body.id, debit: "1", credit: "0" },
        { accountId: accountB.body.id, debit: "0", credit: "1" },
      ],
    }).expect(201);
    expect(journal.body.journalId).toEqual(expect.any(String));

    await post(
      "/api/v1/business-control/inventory/items",
      { name: "No permission", ...scope, tenantId: tenant, ownerUserAccountId: userA },
      authorizationB(),
    ).expect(400);
    await post(
      "/api/v1/business-control/inventory/items",
      { name: "No permission", ...scope },
      authorizationB(),
    ).expect(403);
  });

  it("records F&B catalogue, production, service, waste and shared-ledger settlement", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Food",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Kitchen",
      ...scope,
    }).expect(201);
    const product = await post("/api/v1/food-and-beverage/products", {
      name: "Plate",
      inventoryItemId: item.body.id,
      ...scope,
    }).expect(201);
    await post("/api/v1/food-and-beverage/recipe-lines", {
      productId: product.body.id,
      itemId: item.body.id,
      quantity: "1",
      ...scope,
    }).expect(201);
    const menu = await post("/api/v1/food-and-beverage/menus", { name: "Dinner", ...scope }).expect(
      201,
    );
    await post("/api/v1/food-and-beverage/menu-products", {
      menuId: menu.body.id,
      productId: product.body.id,
      ...scope,
    }).expect(201);

    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "1",
      destinationLocationId: location.body.id,
      reason: "opening stock",
    }).expect(201);
    const production = await post("/api/v1/food-and-beverage/production", {
      productId: product.body.id,
      locationId: location.body.id,
      yieldQuantity: "1",
    }).expect(201);
    expect(production.body.id).toEqual(expect.any(String));

    const order = await post("/api/v1/food-and-beverage/service-orders", {
      description: "Table 1",
      amount: "1.00",
      currencyCode: "USD",
      ...scope,
    }).expect(201);
    await post("/api/v1/food-and-beverage/service-lines", {
      orderId: order.body.id,
      productId: product.body.id,
      quantity: "1",
      ...scope,
    }).expect(201);
    await post("/api/v1/food-and-beverage/waste", {
      ...scope,
      itemId: item.body.id,
      locationId: location.body.id,
      quantity: "0.25",
      reason: "spoilage",
    }).expect(201);

    const accountA = await post("/api/v1/business-control/finance/ledger-accounts", {
      name: "F&B Cash",
      code: "FB_CASH",
      accountType: "asset",
      ...scope,
    }).expect(201);
    const accountB = await post("/api/v1/business-control/finance/ledger-accounts", {
      name: "F&B Revenue",
      code: "FB_REVENUE",
      accountType: "income",
      ...scope,
    }).expect(201);
    const settlement = await post("/api/v1/food-and-beverage/settlements", {
      orderId: order.body.id,
      currencyCode: "USD",
      lines: [
        { accountId: accountA.body.id, debit: "1", credit: "0" },
        { accountId: accountB.body.id, debit: "0", credit: "1" },
      ],
    }).expect(201);
    expect(settlement.body.id).toEqual(expect.any(String));

    const stock = await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/stock-levels")
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(Array.isArray(stock.body)).toBe(true);
    expect(stock.body.some((row: { item_id?: string }) => row.item_id === item.body.id)).toBe(true);

    const permissions = await request(app.getHttpServer())
      .get("/api/v1/operational/effective-permissions")
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(
      permissions.body.some(
        (row: { code?: string }) => row.code === "food_and_beverage.record_service",
      ),
    ).toBe(true);
    expect(JSON.stringify(permissions.body)).not.toContain(subjectB);

    const workflowPermCatalogue = await request(app.getHttpServer())
      .get("/api/v1/operational/permissions/workflow-catalogue")
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(Array.isArray(workflowPermCatalogue.body)).toBe(true);
    expect(
      workflowPermCatalogue.body.every(
        (row: { code?: string }) => row.code?.startsWith("workflow."),
      ),
    ).toBe(true);
    expect(
      workflowPermCatalogue.body.some((row: { code?: string }) => row.code === "workflow.approve"),
    ).toBe(true);

    const journalRead = await request(app.getHttpServer())
      .get("/api/v1/operational/finance/journals")
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(Array.isArray(journalRead.body)).toBe(true);
  });
});

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      "INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'IMPL-015', 'active')",
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $3, 'active'), ($2, $4, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id, status = EXCLUDED.status`,
      [userA, userB, subjectA, subjectB],
    );
    await admin.query(
      "INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active')",
      [tenant, userA, userB],
    );
    await admin.query(
      "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Legal', 'active', $3)",
      [legalEntity, tenant, userA],
    );
    await admin.query(
      "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Business', 'active', $4)",
      [business, tenant, legalEntity, userA],
    );
    await admin.query(
      "INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id) VALUES ($1, 'food_and_beverage', 'business', $2, 'active', $3)",
      [tenant, business, userA],
    );
    for (const [table, codes] of Object.entries(grants)) {
      for (const code of codes) {
        await admin.query(
          `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           SELECT $1, $2, permission.id, 'business', $3, 'active', $2 FROM permissions AS permission WHERE permission.code = $4`,
          [tenant, userA, business, code],
        );
      }
    }
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}
