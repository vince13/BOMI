import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const legalEntity = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "33333333-3333-4333-8333-333333333333";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const secret = process.env.SUPABASE_JWT_SECRET ?? "c-ux-04-disposable-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
const scope = { scopeType: "business" as const, scopeId: business };

const financePerms = [
  "finance.read",
  "finance.manage_accounts",
  "finance.post",
  "finance.record_invoice",
] as const;
const procurementPerms = [
  "procurement.read",
  "procurement.manage_suppliers",
  "procurement.request",
  "procurement.order",
  "procurement.receive",
] as const;
const inventoryPerms = ["inventory.read", "inventory.manage", "inventory.move"] as const;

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

async function grantCodes(
  admin: Client,
  table: string,
  actorId: string,
  codes: readonly string[],
  scopeType: string,
  scopeId: string | null,
) {
  for (const code of codes) {
    await admin.query(
      `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1, $2, perm.id, $3, $4::uuid, 'active', $2
       FROM permissions AS perm
       WHERE perm.code = $5
         AND NOT EXISTS (
           SELECT 1 FROM ${table} AS g
           WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = perm.id
             AND g.scope_type = $3 AND g.scope_id IS NOT DISTINCT FROM $4::uuid AND g.status = 'active'
         )`,
      [tenant, actorId, scopeType, scopeId, code],
    );
  }
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'C-UX-04 Assurance', 'active') ON CONFLICT DO NOTHING`,
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $3, 'active'), ($2, $4, 'active')
       ON CONFLICT DO NOTHING`,
      [userA, userB, subjectA, subjectB],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active')
       ON CONFLICT DO NOTHING`,
      [tenant, userA, userB],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Assurance Legal', 'active', $3)
       ON CONFLICT DO NOTHING`,
      [legalEntity, tenant, userA],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Assurance Business', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [business, tenant, legalEntity, userA],
    );
    await grantCodes(admin, "finance_permission_grants", userA, financePerms, "business", business);
    await grantCodes(admin, "procurement_permission_grants", userA, procurementPerms, "business", business);
    await grantCodes(admin, "inventory_permission_grants", userA, inventoryPerms, "business", business);
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("C-UX-04 finance and procurement domain write (disposable PostgreSQL)", () => {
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

  function get(path: string, authorization = authorizationA()) {
    return request(app.getHttpServer())
      .get(path)
      .set("authorization", authorization)
      .set("x-tenant-id", tenant);
  }

  it("exposes exact-node grants on effective-permissions for assurance actor", async () => {
    const res = await get("/api/v1/operational/effective-permissions").expect(200);
    const atBusiness = (res.body as { code: string; scope_type: string; scope_id: string }[]).filter(
      (row) => row.scope_type === "business" && row.scope_id === business,
    );
    const codes = atBusiness.map((row) => row.code).sort();
    const expected = [...financePerms, ...procurementPerms, ...inventoryPerms].sort();
    expect(codes).toEqual(expected);
    expect(codes).not.toContain("inventory.adjust");
  });

  it("completes finance write journey: accounts, balanced journal, invoice", async () => {
    const cash = await post("/api/v1/business-control/finance/ledger-accounts", {
      code: `CUX04-CASH-${Date.now()}`,
      name: "C-UX-04 Cash",
      accountType: "asset",
      ...scope,
    }).expect(201);
    const revenue = await post("/api/v1/business-control/finance/ledger-accounts", {
      code: `CUX04-REV-${Date.now()}`,
      name: "C-UX-04 Revenue",
      accountType: "income",
      ...scope,
    }).expect(201);

    await post("/api/v1/business-control/finance/journals", {
      currencyCode: "USD",
      lines: [
        { accountId: cash.body.id, debit: "10", credit: "0" },
        { accountId: revenue.body.id, debit: "0", credit: "10" },
      ],
      ...scope,
    }).expect(201);

    const journals = await get("/api/v1/operational/finance/journals").expect(200);
    expect(Array.isArray(journals.body)).toBe(true);
    expect(journals.body.length).toBeGreaterThan(0);

    await post("/api/v1/business-control/finance/invoices", {
      amount: "10",
      currencyCode: "USD",
      description: "C-UX-04 supplier invoice",
      ...scope,
    }).expect(201);

    const unbalanced = await post("/api/v1/business-control/finance/journals", {
      currencyCode: "USD",
      lines: [
        { accountId: cash.body.id, debit: "1", credit: "0" },
        { accountId: revenue.body.id, debit: "0", credit: "2" },
      ],
      ...scope,
    }).expect(400);
    expect(unbalanced.body.code).toBe("finance_journal_unbalanced");
  });

  it("completes procurement journey: item, location, supplier, requisition, order, receipt", async () => {
    const item = await post("/api/v1/business-control/inventory/items", {
      name: `C-UX-04 Item ${Date.now()}`,
      ...scope,
    }).expect(201);
    const location = await post("/api/v1/business-control/inventory/locations", {
      name: `C-UX-04 Store ${Date.now()}`,
      ...scope,
    }).expect(201);
    const supplier = await post("/api/v1/business-control/procurement/suppliers", {
      name: `C-UX-04 Supplier ${Date.now()}`,
      address: "4 Warehouse Row",
      phone: "08004445555",
      accountNumber: "5544332211",
      bank: "Ops Bank",
      ...scope,
    }).expect(201);
    const requisition = await post("/api/v1/business-control/procurement/requisitions", {
      itemId: item.body.id,
      quantity: "2",
      description: "C-UX-04 restock",
      ...scope,
    }).expect(201);
    const order = await post("/api/v1/business-control/procurement/orders", {
      requisitionId: requisition.body.id,
      supplierId: supplier.body.id,
      itemId: item.body.id,
      quantity: "2",
      ...scope,
    }).expect(201);
    await post("/api/v1/business-control/procurement/goods-receipts", {
      orderId: order.body.id,
      locationId: location.body.id,
    }).expect(201);

    const suppliersRead = await get("/api/v1/operational/procurement/suppliers").expect(200);
    expect(
      suppliersRead.body.some((row: { id?: string }) => row.id === supplier.body.id),
    ).toBe(true);
    const levels = await get("/api/v1/operational/inventory/stock-levels").expect(200);
    expect(Array.isArray(levels.body)).toBe(true);
  });

  it("denies cross-actor writes without grants", async () => {
    await post(
      "/api/v1/business-control/procurement/suppliers",
      { name: "Denied Supplier", ...scope },
      authorizationB(),
    ).expect(403);
    await post(
      "/api/v1/business-control/finance/ledger-accounts",
      { code: "DENY", name: "Denied", accountType: "asset", ...scope },
      authorizationB(),
    ).expect(403);
  });

  it("rejects client identity injection on business-control bodies", async () => {
    await post("/api/v1/business-control/procurement/suppliers", {
      name: "Injected",
      tenantId: tenant,
      ownerUserAccountId: userB,
      ...scope,
    }).expect(400);
  });
});