import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const legalEntity = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";
const userSubmitter = "11111111-1111-4111-8111-111111111111";
const userApprover = "22222222-2222-4222-8222-222222222222";
const userPoster = "33333333-3333-4333-8333-333333333333";
const userOtherTenant = "44444444-4444-4444-8444-444444444444";
const subjectSubmitter = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const subjectApprover = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0002";
const subjectPoster = "cccccccc-cccc-4ccc-8ccc-cccccccc0003";
const subjectOtherTenant = "dddddddd-dddd-4ddd-8ddd-dddddddd0004";
const supplierId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa101";
const item1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa102";
const item2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa103";
const locationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa104";
const badItem = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const secret = process.env.SUPABASE_JWT_SECRET ?? "forms-slice4-disposable-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
const scope = { scopeType: "business" as const, scopeId: business };

/** All grants inserted by this spec are owned by the submitter fixture (not the grantee). */
const slice4HarnessGrantOwner = userSubmitter;

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const authSubmitter = () => `Bearer ${token(subjectSubmitter)}`;
const authApprover = () => `Bearer ${token(subjectApprover)}`;
const authPoster = () => `Bearer ${token(subjectPoster)}`;
const authOtherTenant = () => `Bearer ${token(subjectOtherTenant)}`;

/**
 * Remove only procurement posting grants provisioned by this harness for the slice-4 reviewer.
 * Scoped to: slice-4 tenant, single actor, business scope, active status, harness owner id,
 * and permission codes procurement.request | procurement.order.
 */
async function revokeHarnessProcurementPostingGrants(
  admin: Client,
  actorId: string,
  scopeType: string,
  scopeId: string,
): Promise<number> {
  const r = await admin.query(
    `DELETE FROM procurement_permission_grants AS g
      USING permissions AS perm
     WHERE g.permission_id = perm.id
       AND g.tenant_id = $1::uuid
       AND g.actor_user_account_id = $2::uuid
       AND g.scope_type = $3
       AND g.scope_id = $4::uuid
       AND g.status = 'active'
       AND g.owner_user_account_id = $5::uuid
       AND perm.code IN ('procurement.request', 'procurement.order')`,
    [tenant, actorId, scopeType, scopeId, slice4HarnessGrantOwner],
  );
  return r.rowCount ?? 0;
}

/**
 * One-time cleanup for grants created before harness-owner tagging (owner equalled actor).
 * Same tenant / actor / scope / codes as above; does not touch grants owned by other accounts.
 */
async function revokeLegacySelfOwnedProcurementPostingGrants(
  admin: Client,
  actorId: string,
  scopeType: string,
  scopeId: string,
): Promise<number> {
  const r = await admin.query(
    `DELETE FROM procurement_permission_grants AS g
      USING permissions AS perm
     WHERE g.permission_id = perm.id
       AND g.tenant_id = $1::uuid
       AND g.actor_user_account_id = $2::uuid
       AND g.owner_user_account_id = $2::uuid
       AND g.scope_type = $3
       AND g.scope_id = $4::uuid
       AND g.status = 'active'
       AND perm.code IN ('procurement.request', 'procurement.order')`,
    [tenant, actorId, scopeType, scopeId],
  );
  return r.rowCount ?? 0;
}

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
         SELECT $1, $2, perm.id, $3, $4::uuid, 'active', $6::uuid
         FROM permissions AS perm
         WHERE perm.code = $5
           AND NOT EXISTS (
             SELECT 1 FROM ${table} AS g
             WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = perm.id
               AND g.scope_type = $3 AND g.scope_id IS NOT DISTINCT FROM $4::uuid AND g.status = 'active'
           )`,
        [tenant, actorId, scopeType, scopeId, code, slice4HarnessGrantOwner],
      );
    }
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

function poPayload(supplier: string, lines: Array<{ itemId: string; description: string; qty: string }>) {
  return {
    supplierId: supplier,
    supplierName: "Slice 4 Supplier",
    orderDate: "2026-12-20",
    items: lines.map((line, index) => ({
      id: `line-${index + 1}`,
      itemId: line.itemId,
      description: line.description,
      qty: line.qty,
      unit: "ea",
      unitCost: "100",
      lineTotal: String(Number(line.qty) * 100),
    })),
    subtotal: String(lines.reduce((sum, l) => sum + Number(l.qty) * 100, 0)),
    total: String(lines.reduce((sum, l) => sum + Number(l.qty) * 100, 0)),
    currency: "NGN",
  };
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Slice 4', 'active'), ($2, 'Other', 'active')
       ON CONFLICT DO NOTHING`,
      [tenant, tenantB],
    );
    for (const [accountId, subjectId] of [
      [userSubmitter, subjectSubmitter],
      [userApprover, subjectApprover],
      [userPoster, subjectPoster],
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
         ($1, $2, 'active'), ($1, $3, 'active'), ($1, $4, 'active'), ($5, $6, 'active')
       ON CONFLICT DO NOTHING`,
      [tenant, userSubmitter, userApprover, userPoster, tenantB, userOtherTenant],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Legal', 'active', $3)
       ON CONFLICT DO NOTHING`,
      [legalEntity, tenant, userSubmitter],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Biz', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [business, tenant, legalEntity, userSubmitter],
    );
    await admin.query(
      `INSERT INTO procurement_suppliers (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Slice supplier', 'business', $3, $4) ON CONFLICT DO NOTHING`,
      [tenant, supplierId, business, userSubmitter],
    );
    await admin.query(
      `INSERT INTO inventory_items (tenant_id, id, name, scope_type, scope_id, owner_user_account_id) VALUES
         ($1, $2, 'Item 1', 'business', $4, $5),
         ($1, $3, 'Item 2', 'business', $4, $5) ON CONFLICT DO NOTHING`,
      [tenant, item1, item2, business, userSubmitter],
    );
    await admin.query(
      `INSERT INTO inventory_locations (tenant_id, id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Main store', 'business', $3, $4) ON CONFLICT DO NOTHING`,
      [tenant, locationId, business, userSubmitter],
    );
    await revokeLegacySelfOwnedProcurementPostingGrants(admin, userApprover, "business", business);
    await grantCodes(admin, "workflow_permission_grants", userSubmitter, ["workflow.submit"], "business", business);
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userSubmitter,
      ["procurement.read"],
      "business",
      business,
    );
    await grantCodes(admin, "workflow_permission_grants", userApprover, ["workflow.approve"], "business", business);
    await grantCodes(
      admin,
      "workflow_permission_grants",
      userPoster,
      ["workflow.approve", "workflow.submit"],
      "business",
      business,
    );
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userPoster,
      ["procurement.read", "procurement.request", "procurement.order", "procurement.receive"],
      "business",
      business,
    );
    await grantCodes(
      admin,
      "finance_permission_grants",
      userApprover,
      ["finance.read", "finance.record_invoice"],
      "business",
      business,
    );
    await grantCodes(admin, "finance_permission_grants", userPoster, ["finance.read"], "business", business);
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userApprover,
      ["procurement.read", "procurement.receive"],
      "business",
      business,
    );
    await revokeHarnessProcurementPostingGrants(admin, userApprover, "business", business);
    await grantCodes(admin, "inventory_permission_grants", userPoster, ["inventory.read"], "business", business);
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("Forms canonical posting (disposable PostgreSQL, HTTP)", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };

  jest.setTimeout(120_000);

  beforeAll(async () => {
    process.env.FORMS_POSTING_STALE_SECONDS = "0";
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

  beforeEach(async () => {
    await revokeHarnessProcurementPostingGrants(admin, userApprover, "business", business);
  });

  function api(
    method: "get" | "post" | "patch",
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

  it("runs multi-line PO create → save → submit → approve (posting fails) → retry → procurement + GRN", async () => {
    const created = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "purchase_order",
      ...scope,
      data: poPayload(supplierId, [
        { itemId: item1, description: "Rice", qty: "5" },
        { itemId: item2, description: "Beans", qty: "3" },
      ]),
      totals: { subtotal: 800, total: 800, currency: "NGN" },
    }).expect(201);
    const formId = created.body.id as string;
    expect(created.body.revision).toBe(1);

    const patched = await api("patch", `/api/v1/forms/${formId}`, authSubmitter(), {
      expectedRevision: created.body.revision,
      data: poPayload(supplierId, [
        { itemId: item1, description: "Rice polished", qty: "5" },
        { itemId: item2, description: "Beans dried", qty: "3" },
      ]),
      totals: { subtotal: 800, total: 800, currency: "NGN" },
    }).expect(200);
    expect(patched.body.data.items).toHaveLength(2);
    expect(patched.body.data.supplierId).toBe(supplierId);

    const reloaded = await api("get", `/api/v1/forms/${formId}`, authSubmitter()).expect(200);
    expect(reloaded.body.data.items[0].itemId).toBe(item1);

    const submitted = await api("post", `/api/v1/forms/${formId}/submit`, authSubmitter(), {
      expectedRevision: patched.body.revision,
    }).expect(200);
    expect(submitted.body.status).toBe("submitted");

    const postingPerms = await admin.query<{ code: string }>(
      `SELECT perm.code
         FROM procurement_permission_grants AS g
         JOIN permissions AS perm ON perm.id = g.permission_id
        WHERE g.tenant_id = $1::uuid
          AND g.actor_user_account_id = $2::uuid
          AND g.scope_type = 'business'
          AND g.scope_id = $3::uuid
          AND g.status = 'active'
          AND perm.code IN ('procurement.request', 'procurement.order')`,
      [tenant, userApprover, business],
    );
    expect(postingPerms.rows).toHaveLength(0);

    const approved = await api("post", `/api/v1/forms/${formId}/approve`, authApprover(), {
      expectedRevision: submitted.body.revision,
    }).expect(200);
    expect(["posting_failed", "approved_pending_posting"]).toContain(approved.body.status);

    const failedRow = await api("get", `/api/v1/forms/${formId}`, authApprover()).expect(200);
    expect(failedRow.body.status).toBe("posting_failed");
    expect(String(failedRow.body.posting_error ?? "")).not.toBe("");

    const headersBefore = await admin.query(
      "SELECT COUNT(*)::int AS c FROM procurement_purchase_orders WHERE source_form_instance_id = $1::uuid",
      [formId],
    );
    expect(headersBefore.rows[0].c).toBe(0);

    await grantCodes(
      admin,
      "procurement_permission_grants",
      userApprover,
      ["procurement.request", "procurement.order"],
      "business",
      business,
    );

    const posted = await api("post", `/api/v1/forms/${formId}/post-canonical`, authApprover(), {
      expectedRevision: failedRow.body.revision,
    }).expect(200);
    expect(posted.body.status).toBe("posted");

    const dupPost = await api("post", `/api/v1/forms/${formId}/post-canonical`, authApprover(), {
      expectedRevision: posted.body.revision,
    });
    expect([200, 409]).toContain(dupPost.status);
    if (dupPost.status === 200) expect(dupPost.body.status).toBe("posted");

    const headers = await admin.query(
      `SELECT id, document_number FROM procurement_purchase_orders WHERE source_form_instance_id = $1::uuid`,
      [formId],
    );
    expect(headers.rowCount).toBe(1);
    const poId = headers.rows[0].id as string;
    const lines = await admin.query(
      "SELECT COUNT(*)::int AS c FROM procurement_purchase_order_lines WHERE purchase_order_id = $1::uuid",
      [poId],
    );
    expect(lines.rows[0].c).toBe(2);

    const docs = await api(
      "get",
      `/api/v1/operational/procurement/purchase-order-documents?scopeType=business&scopeId=${business}`,
      authPoster(),
    ).expect(200);
    expect(docs.body.some((row: { id: string }) => row.id === poId)).toBe(true);

    const linesAll = await api(
      "get",
      `/api/v1/operational/procurement/purchase-order-document-lines?scopeType=business&scopeId=${business}`,
      authPoster(),
    ).expect(200);
    expect(linesAll.body.length).toBeGreaterThanOrEqual(2);

    const linesFiltered = await api(
      "get",
      `/api/v1/operational/procurement/purchase-order-document-lines?scopeType=business&scopeId=${business}&purchaseOrderId=${poId}`,
      authPoster(),
    ).expect(200);
    expect(linesFiltered.body.length).toBe(2);
    expect(
      linesFiltered.body.every((row: { purchase_order_id: string }) => row.purchase_order_id === poId),
    ).toBe(true);

    const links = await api("get", `/api/v1/forms/${formId}/document-links`, authSubmitter()).expect(200);
    expect(links.body.some((l: { entity_type: string }) => l.entity_type === "procurement_purchase_order")).toBe(
      true,
    );

    const grn = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "goods_received_note",
      ...scope,
      data: {
        purchaseOrderId: poId,
        locationId,
        dateReceived: "2026-12-21",
        items: [{ description: "Rice", qtyReceived: "5" }],
      },
    }).expect(201);
    const grnId = grn.body.id as string;
    const grnSubmitted = await api("post", `/api/v1/forms/${grnId}/submit`, authSubmitter(), {
      expectedRevision: grn.body.revision,
    }).expect(200);
    const grnApproved = await api("post", `/api/v1/forms/${grnId}/approve`, authApprover(), {
      expectedRevision: grnSubmitted.body.revision,
    }).expect(200);
    expect(grnApproved.body.status).toBe("posted");

    const receipts = await admin.query(
      `SELECT COUNT(*)::int AS c FROM procurement_receipts r
        JOIN procurement_orders o ON o.id = r.order_id
       WHERE o.purchase_order_id = $1::uuid`,
      [poId],
    );
    expect(receipts.rows[0].c).toBe(2);

    const grnDup = await api("post", `/api/v1/forms/${grnId}/post-canonical`, authApprover(), {
      expectedRevision: grnApproved.body.revision,
    });
    expect([200, 409]).toContain(grnDup.status);
  });

  it("exposes auth session for the seeded submitter tenant", async () => {
    const session = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", authSubmitter())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(session.body.tenantId).toBe(tenant);
    expect(session.body.userAccountId).toBe(userSubmitter);
  });

  it("denies self-approval and cross-tenant reads", async () => {
    const created = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "purchase_order",
      ...scope,
      data: poPayload(supplierId, [{ itemId: item1, description: "Salt", qty: "1" }]),
    }).expect(201);
    await api("post", `/api/v1/forms/${created.body.id}/submit`, authSubmitter(), {
      expectedRevision: created.body.revision,
    }).expect(200);
    const self = await api("post", `/api/v1/forms/${created.body.id}/approve`, authSubmitter(), {
      expectedRevision: created.body.revision + 1,
    }).expect(403);
    expect(self.body.code).toBe("no_self_approval");

    const foreign = await api(
      "get",
      `/api/v1/forms/${created.body.id}`,
      authOtherTenant(),
      undefined,
      tenantB,
    ).expect(404);
    expect(foreign.body.code).toBeDefined();
  });

  it("rolls back partial PO posting and allows retry after bad item reference", async () => {
    const created = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "purchase_order",
      ...scope,
      data: poPayload(supplierId, [{ itemId: badItem, description: "Ghost item", qty: "1" }]),
    }).expect(201);
    await api("post", `/api/v1/forms/${created.body.id}/submit`, authSubmitter(), {
      expectedRevision: created.body.revision,
    }).expect(200);
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userApprover,
      ["procurement.request", "procurement.order"],
      "business",
      business,
    );
    const approved = await api("post", `/api/v1/forms/${created.body.id}/approve`, authApprover(), {
      expectedRevision: created.body.revision + 1,
    }).expect(200);
    expect(approved.body.status).toBe("posting_failed");
    const partial = await admin.query(
      "SELECT COUNT(*)::int AS c FROM procurement_purchase_orders WHERE source_form_instance_id = $1::uuid",
      [created.body.id],
    );
    expect(partial.rows[0].c).toBe(0);
  });

  it("rejects post-canonical with revision conflict and concurrent duplicate posting", async () => {
    const created = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "purchase_order",
      ...scope,
      data: poPayload(supplierId, [{ itemId: item1, description: "Oil", qty: "2" }]),
    }).expect(201);
    await api("post", `/api/v1/forms/${created.body.id}/submit`, authSubmitter(), {
      expectedRevision: created.body.revision,
    }).expect(200);
    await grantCodes(
      admin,
      "procurement_permission_grants",
      userApprover,
      ["procurement.request", "procurement.order"],
      "business",
      business,
    );
    const approved = await api("post", `/api/v1/forms/${created.body.id}/approve`, authApprover(), {
      expectedRevision: created.body.revision + 1,
    }).expect(200);
    if (approved.body.status !== "posted") {
      const badRevision = await api(
        "post",
        `/api/v1/forms/${created.body.id}/post-canonical`,
        authApprover(),
        { expectedRevision: 1 },
      ).expect(409);
      expect(badRevision.body.code).toBe("form_conflict");

      const latest = await api("get", `/api/v1/forms/${created.body.id}`, authApprover()).expect(200);
      const [a, b] = await Promise.all([
        api("post", `/api/v1/forms/${created.body.id}/post-canonical`, authApprover(), {
          expectedRevision: latest.body.revision,
        }),
        api("post", `/api/v1/forms/${created.body.id}/post-canonical`, authApprover(), {
          expectedRevision: latest.body.revision,
        }),
      ]);
      const statuses = [a.status, b.status].sort();
      expect(statuses).toEqual(expect.arrayContaining([200, 409]));
    }
  });

  it("posts supplier invoice once under idempotent retry", async () => {
    const created = await api("post", "/api/v1/forms", authSubmitter(), {
      templateCode: "supplier_invoice_control",
      ...scope,
      data: { invoiceNumber: "INV-S4-001", amount: "500" },
      totals: { total: 500, currency: "NGN" },
    }).expect(201);
    await api("post", `/api/v1/forms/${created.body.id}/submit`, authSubmitter(), {
      expectedRevision: created.body.revision,
    }).expect(200);
    const approved = await api("post", `/api/v1/forms/${created.body.id}/approve`, authApprover(), {
      expectedRevision: created.body.revision + 1,
    }).expect(200);
    expect(approved.body.status).toBe("posted");
    const invoices = await admin.query(
      `SELECT COUNT(*)::int AS c FROM finance_invoices`,
    );
    const before = invoices.rows[0].c;
    const retry = await api("post", `/api/v1/forms/${created.body.id}/post-canonical`, authApprover(), {
      expectedRevision: approved.body.revision,
    }).expect(200);
    expect(retry.body.status).toBe("posted");
    const after = await admin.query(`SELECT COUNT(*)::int AS c FROM finance_invoices`);
    expect(after.rows[0].c).toBe(before);
  });
});