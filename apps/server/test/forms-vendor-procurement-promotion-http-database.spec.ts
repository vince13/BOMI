import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "cccccccc-cccc-4ccc-8ccc-cccccccccc10";
const tenantB = "cccccccc-cccc-4ccc-8ccc-cccccccccc11";
const business = "cccccccc-cccc-4ccc-8ccc-cccccccccc12";
const legalEntity = "cccccccc-cccc-4ccc-8ccc-cccccccccc13";
const userPromoter = "cccccccc-cccc-4ccc-8ccc-cccccccccc14";
const userViewer = "cccccccc-cccc-4ccc-8ccc-cccccccccc15";
const userOtherTenant = "cccccccc-cccc-4ccc-8ccc-cccccccccc16";
const subjectPromoter = "cccccccc-cccc-4ccc-8ccc-cccccccccc17";
const subjectViewer = "cccccccc-cccc-4ccc-8ccc-cccccccccc18";
const subjectOtherTenant = "cccccccc-cccc-4ccc-8ccc-cccccccccc19";
const secret = process.env.SUPABASE_JWT_SECRET ?? "forms-vendor-promotion-disposable-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const authPromoter = () => `Bearer ${token(subjectPromoter)}`;
const authViewer = () => `Bearer ${token(subjectViewer)}`;
const authOtherTenant = () => `Bearer ${token(subjectOtherTenant)}`;

const procurementSupplierDetails = {
  address: "1 Market Road",
  phone: "08010000001",
  accountNumber: "0123456789",
  bank: "Example Bank",
} as const;

async function grantCodes(
  admin: Client,
  table: string,
  actorId: string,
  codes: readonly string[],
  scopeType: string,
  scopeId: string | null,
) {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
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
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Promotion A', 'active'), ($2, 'Promotion B', 'active')
       ON CONFLICT DO NOTHING`,
      [tenant, tenantB],
    );
    for (const [accountId, subjectId] of [
      [userPromoter, subjectPromoter],
      [userViewer, subjectViewer],
      [userOtherTenant, subjectOtherTenant],
    ] as const) {
      await admin.query(
        `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active')
         ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id, status = 'active'`,
        [accountId, subjectId],
      );
    }
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $2, 'active'), ($1, $3, 'active'), ($4, $5, 'active')
       ON CONFLICT DO NOTHING`,
      [tenant, userPromoter, userViewer, tenantB, userOtherTenant],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Legal', 'active', $3)
       ON CONFLICT DO NOTHING`,
      [legalEntity, tenant, userPromoter],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Biz', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [business, tenant, legalEntity, userPromoter],
    );
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userPromoter,
      ["procurement.read", "procurement.manage_suppliers"],
      "business",
      business,
    );
    await grantCodes(admin, "workflow_permission_grants", userViewer, ["workflow.submit"], "business", business);
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("Forms vendor → procurement supplier promotion (disposable PostgreSQL, HTTP)", () => {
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

  function api(
    method: "get" | "post",
    path: string,
    authorization: string,
    body?: Record<string, unknown>,
    tenantId: string = tenant,
  ) {
    const req = request(app.getHttpServer())[method](path)
      .set("authorization", authorization)
      .set("x-tenant-id", tenantId);
    if (body) return req.send(body);
    return req;
  }

  async function createVendor(name: string) {
    const created = await api("post", "/api/v1/forms/vendors", authPromoter(), {
      name,
      address: "1 Market Road",
      phone: "08010000001",
      accountNumber: "0123456789",
      bank: "Example Bank",
    }).expect(201);
    return created.body as { id: string; name: string };
  }

  it("promotes an expense vendor into a scoped procurement supplier and links durably", async () => {
    const vendor = await createVendor(`Promotion Shop ${Date.now()}`);

    const promoted = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(200);

    expect(promoted.body.alreadyLinked).toBe(false);
    expect(promoted.body.procurementSupplierId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(promoted.body.procurementSupplierId).not.toBe(vendor.id);

    const listed = await api("get", "/api/v1/forms/vendors", authPromoter()).expect(200);
    const row = (listed.body as Array<{ id: string; linkedProcurementSupplierId: string }>).find(
      (item) => item.id === vendor.id,
    );
    expect(row?.linkedProcurementSupplierId).toBe(promoted.body.procurementSupplierId);

    const suppliers = await api("get", "/api/v1/operational/procurement/suppliers", authPromoter()).expect(200);
    const supplierRow = (suppliers.body as Array<Record<string, unknown>>).find(
      (item) => item.id === promoted.body.procurementSupplierId,
    );
    expect(supplierRow).toBeDefined();
    expect(supplierRow?.phone).toBe("08010000001");
    expect(supplierRow?.address).toBe("1 Market Road");
    expect(supplierRow?.account_number).toBe("0123456789");
    expect(supplierRow?.bank).toBe("Example Bank");
    expect(supplierRow?.email ?? null).toBeNull();
  });

  it("rejects promotion when expense vendor is missing banking details", async () => {
    const created = await api("post", "/api/v1/forms/vendors", authPromoter(), {
      name: `Incomplete Shop ${Date.now()}`,
      address: "2 Side Street",
      phone: "08020000002",
    }).expect(201);

    const failed = await api(
      "post",
      `/api/v1/forms/vendors/${created.body.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(409);

    expect(failed.body.code).toBe("expense_vendor_incomplete_for_procurement");
  });

  it("does not create duplicate suppliers on repeat promotion", async () => {
    const vendor = await createVendor(`Idempotent Shop ${Date.now()}`);
    const first = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(200);
    const second = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(200);

    expect(second.body.alreadyLinked).toBe(true);
    expect(second.body.procurementSupplierId).toBe(first.body.procurementSupplierId);

    const count = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM procurement_suppliers
        WHERE tenant_id = $1::uuid AND name = $2`,
      [tenant, vendor.name],
    );
    expect(count.rows[0]?.count).toBe("1");
  });

  it("rejects promotion without procurement.manage_suppliers", async () => {
    const vendor = await createVendor(`No Permit Shop ${Date.now()}`);
    await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authViewer(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(403);

    const row = await admin.query<{ linked_procurement_supplier_id: string | null }>(
      `SELECT linked_procurement_supplier_id FROM expense_vendors WHERE id = $1::uuid`,
      [vendor.id],
    );
    expect(row.rows[0]?.linked_procurement_supplier_id).toBeNull();
  });

  it("rejects cross-tenant promotion and tenant-wide scope", async () => {
    const vendor = await createVendor(`Tenant Guard Shop ${Date.now()}`);
    await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "tenant", scopeId: tenant, confirm: true },
    ).expect(400);

    await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
      tenantB,
    ).expect(403);
  });

  it("rejects name conflict at scope without linking an existing supplier", async () => {
    const conflictName = `Existing Scope Supplier ${Date.now()}`;
    await api("post", "/api/v1/business-control/procurement/suppliers", authPromoter(), {
      name: conflictName,
      scopeType: "business",
      scopeId: business,
      ...procurementSupplierDetails,
    }).expect(201);
    const vendor = await createVendor(conflictName);
    const failed = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(409);
    expect(failed.body.code).toBe("procurement_supplier_name_conflict");

    const row = await admin.query<{ linked_procurement_supplier_id: string | null }>(
      `SELECT linked_procurement_supplier_id FROM expense_vendors WHERE id = $1::uuid`,
      [vendor.id],
    );
    expect(row.rows[0]?.linked_procurement_supplier_id).toBeNull();
  });

  it("rejects vendor API body fields that attempt to set promotion link", async () => {
    await api("post", "/api/v1/forms/vendors", authPromoter(), {
      name: `Forge Body ${Date.now()}`,
      address: "1 Market Road",
      phone: "08010000001",
      linkedProcurementSupplierId: business,
    }).expect(400);
  });

  it("preserves promotion link when vendor is saved again through the directory API", async () => {
    const vendor = await createVendor(`Preserve Link ${Date.now()}`);
    const promoted = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(200);

    const updated = await api("post", "/api/v1/forms/vendors", authPromoter(), {
      name: vendor.name,
      address: "2 Updated Road",
      phone: "08029999999",
    }).expect(201);

    expect(updated.body.linkedProcurementSupplierId).toBe(promoted.body.procurementSupplierId);
    expect(updated.body.promotedProcurementScopeId).toBe(business);
  });

  it("blocks application-session SQL from forging or clearing promotion link", async () => {
    const vendor = await createVendor(`Sql Guard ${Date.now()}`);
    const promoted = await api(
      "post",
      `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`,
      authPromoter(),
      { scopeType: "business", scopeId: business, confirm: true },
    ).expect(200);

    const appClient = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await appClient.connect();
    try {
      await appClient.query("BEGIN");
      await appClient.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenant]);
      await appClient.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [userPromoter]);

      try {
        await appClient.query(
          `UPDATE expense_vendors
              SET linked_procurement_supplier_id = $2::uuid,
                  promoted_procurement_scope_type = 'business',
                  promoted_procurement_scope_id = $3::uuid
            WHERE id = $1::uuid AND tenant_id = $4::uuid`,
          [vendor.id, business, business, tenant],
        );
        throw new Error("expected forge update to be rejected");
      } catch (error) {
        expect(error).toMatchObject({ code: "42501" });
      }
      await appClient.query("ROLLBACK");

      await appClient.query("BEGIN");
      await appClient.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenant]);
      await appClient.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [userPromoter]);
      try {
        await appClient.query(
          `UPDATE expense_vendors
              SET linked_procurement_supplier_id = NULL,
                  promoted_procurement_scope_type = NULL,
                  promoted_procurement_scope_id = NULL
            WHERE id = $1::uuid AND tenant_id = $2::uuid`,
          [vendor.id, tenant],
        );
        throw new Error("expected clear update to be rejected");
      } catch (error) {
        expect(error).toMatchObject({ code: "42501" });
      }
      await appClient.query("ROLLBACK");

      const row = await admin.query<{ linked_procurement_supplier_id: string }>(
        `SELECT linked_procurement_supplier_id FROM expense_vendors WHERE id = $1::uuid`,
        [vendor.id],
      );
      expect(row.rows[0]?.linked_procurement_supplier_id).toBe(promoted.body.procurementSupplierId);
    } finally {
      await appClient.end().catch(() => undefined);
    }
  });

  it("handles concurrent promotion with one supplier and consistent responses", async () => {
    const vendor = await createVendor(`Concurrent ${Date.now()}`);
    const path = `/api/v1/forms/vendors/${vendor.id}/promote-procurement-supplier`;
    const body = { scopeType: "business", scopeId: business, confirm: true };
    const run = () =>
      request(app.getHttpServer())
        .post(path)
        .set("authorization", authPromoter())
        .set("x-tenant-id", tenant)
        .send(body);

    const [first, second] = await Promise.all([run(), run()]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body.procurementSupplierId).toBe(second.body.procurementSupplierId);
    const linkedFlags = [first.body.alreadyLinked, second.body.alreadyLinked] as boolean[];
    expect(linkedFlags.filter((value) => value === false)).toHaveLength(1);
    expect(linkedFlags.filter((value) => value === true)).toHaveLength(1);

    const supplierCount = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM procurement_suppliers
        WHERE tenant_id = $1::uuid AND name = $2`,
      [tenant, vendor.name],
    );
    expect(supplierCount.rows[0]?.count).toBe("1");

    const vendorLinks = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM expense_vendors
        WHERE tenant_id = $1::uuid AND id = $2::uuid
          AND linked_procurement_supplier_id = $3::uuid`,
      [tenant, vendor.id, first.body.procurementSupplierId],
    );
    expect(vendorLinks.rows[0]?.count).toBe("1");

    const retry = await run().expect(200);
    expect(retry.body.alreadyLinked).toBe(true);
    expect(retry.body.procurementSupplierId).toBe(first.body.procurementSupplierId);
  });

  it("archives and restores procurement suppliers", async () => {
    const created = await api("post", "/api/v1/business-control/procurement/suppliers", authPromoter(), {
      name: `Archive test ${Date.now()}`,
      scopeType: "business",
      scopeId: business,
      ...procurementSupplierDetails,
    }).expect(201);
    const id = (created.body as { id: string }).id;

    await api(
      "post",
      `/api/v1/business-control/procurement/suppliers/${id}/archive`,
      authPromoter(),
    ).expect(200);

    const active = await api("get", "/api/v1/operational/procurement/suppliers", authPromoter()).expect(
      200,
    );
    expect((active.body as Array<{ id: string }>).some((row) => row.id === id)).toBe(false);

    const archived = await api(
      "get",
      "/api/v1/operational/procurement/suppliers?archived=true",
      authPromoter(),
    ).expect(200);
    expect((archived.body as Array<{ id: string }>).some((row) => row.id === id)).toBe(true);

    await api(
      "post",
      `/api/v1/business-control/procurement/suppliers/${id}/unarchive`,
      authPromoter(),
    ).expect(200);
  });

  it("does not create expense vendors when suppliers are created in Procurement", async () => {
    const before = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM expense_vendors WHERE tenant_id = $1::uuid`,
      [tenant],
    );
    const beforeCount = Number(before.rows[0]?.count ?? "0");

    await api("post", "/api/v1/business-control/procurement/suppliers", authPromoter(), {
      name: `Procurement-only ${Date.now()}`,
      scopeType: "business",
      scopeId: business,
      ...procurementSupplierDetails,
    }).expect(201);

    const after = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM expense_vendors WHERE tenant_id = $1::uuid`,
      [tenant],
    );
    expect(after.rows[0]?.count).toBe(String(beforeCount));
  });
});