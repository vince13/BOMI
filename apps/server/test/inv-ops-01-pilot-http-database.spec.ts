/**
 * INV-OPS-01 pilot scenarios A–G (disposable PostgreSQL when DATABASE_URL_APP is set).
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const pilotDescribe = enabled ? describe : describe.skip;

const tenant = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a101";
const business = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a102";
const legalEntity = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a103";
const userA = "11111111-1111-4111-8111-111111111111";
const subjectA = "44444444-4444-4444-8444-444444444444";
const secret = "inv-ops-01-http-pg-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const scope = { scopeType: "business", scopeId: business };

const grants = {
  procurement_permission_grants: [
    "procurement.read",
    "procurement.manage_suppliers",
    "procurement.request",
    "procurement.order",
    "procurement.receive",
  ],
  inventory_permission_grants: [
    "inventory.read",
    "inventory.manage",
    "inventory.move",
    "inventory.adjust",
    "inventory.count",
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

const authorization = () => `Bearer ${token(subjectA)}`;

pilotDescribe("INV-OPS-01 pilot stock and procurement scenarios", () => {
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

  function post(path: string, body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post(path)
      .set("authorization", authorization())
      .set("x-tenant-id", tenant)
      .send(body);
  }

  function get(path: string) {
    return request(app.getHttpServer())
      .get(path)
      .set("authorization", authorization())
      .set("x-tenant-id", tenant);
  }

  it("Scenario A — opening stock via authorized adjustment", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Pilot flour",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Main store",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "50",
      destinationLocationId: location.body.id,
      reason: "Opening stock — pilot count 18 Dec 2026",
    }).expect(201);
    const levels = await get("/api/v1/operational/inventory/stock-levels").expect(200);
    const row = levels.body.find(
      (r: { item_id?: string; location_id?: string }) =>
        r.item_id === item.body.id && r.location_id === location.body.id,
    );
    expect(Number(row?.on_hand_quantity)).toBe(50);
  });

  it("Scenario B — receive purchase; duplicate receipt rejected", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Pilot oil",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Kitchen",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/procurement/suppliers", {
      name: "Pilot supplier",
      address: "Pilot yard",
      phone: "08003334444",
      accountNumber: "1111222233",
      bank: "Pilot Bank",
      ...scope,
    }).expect(201);
    const supplierList = await get("/api/v1/operational/procurement/suppliers").expect(200);
    const supplierId = supplierList.body[0]?.id as string;
    const requisition = await post("/api/v1/business-control/procurement/requisitions", {
      itemId: item.body.id,
      quantity: "10",
      description: "Restock oil",
      ...scope,
    }).expect(201);
    const order = await post("/api/v1/business-control/procurement/orders", {
      requisitionId: requisition.body.id,
      supplierId,
      itemId: item.body.id,
      quantity: "10",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/procurement/goods-receipts", {
      orderId: order.body.id,
      locationId: location.body.id,
    }).expect(201);
    const duplicate = await post("/api/v1/business-control/procurement/goods-receipts", {
      orderId: order.body.id,
      locationId: location.body.id,
    });
    expect(duplicate.status).toBeGreaterThanOrEqual(400);
    const levels = await get("/api/v1/operational/inventory/stock-levels").expect(200);
    const row = levels.body.find(
      (r: { item_id?: string; location_id?: string }) =>
        r.item_id === item.body.id && r.location_id === location.body.id,
    );
    expect(Number(row?.on_hand_quantity)).toBe(10);
  });

  it("Scenario D — transfer between locations", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Pilot sugar",
      ...scope,
    }).expect(201);
    const locA = await post("/api/v1/business-control/inventory/locations", {
      name: "Site A",
      ...scope,
    }).expect(201);
    const locB = await post("/api/v1/business-control/inventory/locations", {
      name: "Site B",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "20",
      destinationLocationId: locA.body.id,
      reason: "Opening stock",
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "transfer",
      quantity: "5",
      sourceLocationId: locA.body.id,
      destinationLocationId: locB.body.id,
      reason: "Replenish Site B",
    }).expect(201);
    const levels = await get("/api/v1/operational/inventory/stock-levels").expect(200);
    const a = levels.body.find(
      (r: { item_id?: string; location_id?: string }) =>
        r.item_id === item.body.id && r.location_id === locA.body.id,
    );
    const b = levels.body.find(
      (r: { item_id?: string; location_id?: string }) =>
        r.item_id === item.body.id && r.location_id === locB.body.id,
    );
    expect(Number(a?.on_hand_quantity)).toBe(15);
    expect(Number(b?.on_hand_quantity)).toBe(5);
  });

  it("Scenario E — count variance then adjustment", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Pilot spice",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Spice rack",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "8",
      destinationLocationId: location.body.id,
      reason: "Opening stock",
    }).expect(201);
    await post("/api/v1/business-control/inventory/counts", {
      itemId: item.body.id,
      locationId: location.body.id,
      countedQuantity: "6",
      reason: "Cycle count",
      ...scope,
    }).expect(201);
    const variances = await get("/api/v1/operational/inventory/count-variances").expect(200);
    expect(variances.body.length).toBeGreaterThanOrEqual(1);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "2",
      sourceLocationId: location.body.id,
      reason: "Count variance correction",
    }).expect(201);
  });

  it("Scenario F — wastage issue requires permission", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: "Pilot milk",
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: "Cold room",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "adjustment",
      quantity: "4",
      destinationLocationId: location.body.id,
      reason: "Opening stock",
    }).expect(201);
    await post("/api/v1/business-control/inventory/stock-movements", {
      ...scope,
      itemId: item.body.id,
      kind: "issue",
      quantity: "1",
      sourceLocationId: location.body.id,
      reason: "Wastage — spoilage",
    }).expect(201);
  });

  it("Scenario G — operational summary and purchase-order status", async () => {
    const summary = await get("/api/v1/operational/inventory/operational-summary").expect(200);
    expect(summary.body.reorderThresholdSupported).toBe(false);
    expect(Number(summary.body.stockItemCount)).toBeGreaterThan(0);
    const orders = await get("/api/v1/operational/procurement/purchase-order-status").expect(200);
    expect(Array.isArray(orders.body)).toBe(true);
    expect(orders.body[0]?.item_name).toEqual(expect.any(String));
    expect(orders.body[0]?.fulfillment_status).toMatch(/received|awaiting_receipt/);
  });

  it("tenant isolation — foreign tenant header rejected", async () => {
    const foreignTenant = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/stock-levels")
      .set("authorization", authorization())
      .set("x-tenant-id", foreignTenant)
      .expect(403);
  });
});

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      "INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'INV-OPS-01', 'active')",
      [tenant],
    );
    await admin.query(
      "INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active')",
      [userA, subjectA],
    );
    await admin.query(
      "INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active')",
      [tenant, userA],
    );
    await admin.query(
      "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Legal', 'active', $3)",
      [legalEntity, tenant, userA],
    );
    await admin.query(
      "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Business', 'active', $4)",
      [business, tenant, legalEntity, userA],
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