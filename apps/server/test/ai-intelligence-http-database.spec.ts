import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenantA = "c0a00000-0000-4000-8000-000000000001";
const tenantB = "c0a00000-0000-4000-8000-000000000002";
const userA = "c0a00000-0000-4000-8000-000000000011";
const subjectA = "c0a00000-0000-4000-8000-000000000021";
const legalA = "c0a00000-0000-4000-8000-000000000031";
const businessA = "c0a00000-0000-4000-8000-000000000041";
const branchA = "c0a00000-0000-4000-8000-000000000051";
const invoiceBusiness = "c0a00000-0000-4000-8000-000000000061";
const invoiceBranch = "c0a00000-0000-4000-8000-000000000062";
const legalB = "c0a00000-0000-4000-8000-000000000071";
const businessB = "c0a00000-0000-4000-8000-000000000072";
const invoiceOtherTenant = "c0a00000-0000-4000-8000-000000000073";
const auditEvent = "c0a00000-0000-4000-8000-000000000081";
const secret = process.env.SUPABASE_JWT_SECRET ?? "ai-intelligence-disposable-secret";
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

async function grant(
  admin: Client,
  table: string,
  code: string,
  scopeType: string,
  scopeId: string | null,
): Promise<void> {
  await admin.query(
    `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1, $2, p.id, $3, $4::uuid, 'active', $2
     FROM permissions p WHERE p.code = $5
       AND NOT EXISTS (
         SELECT 1 FROM ${table} g WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2
           AND g.permission_id = p.id AND g.scope_type = $3
           AND g.scope_id IS NOT DISTINCT FROM $4::uuid AND g.status = 'active'
       )`,
    [tenantA, userA, scopeType, scopeId, code],
  );
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
        ($1, 'AI Intelligence Tenant A', 'active'),
        ($2, 'AI Intelligence Tenant B', 'active')
       ON CONFLICT DO NOTHING`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active')
       ON CONFLICT DO NOTHING`,
      [userA, subjectA],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active')
       ON CONFLICT DO NOTHING`,
      [tenantA, userA],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
        ($1, $2, 'AI Intelligence Legal A', 'active', $4),
        ($3, $5, 'AI Intelligence Legal B', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [legalA, tenantA, legalB, userA, tenantB],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
        ($1, $2, $3, 'AI Intelligence Business A', 'active', $6),
        ($4, $5, $7, 'AI Intelligence Business B', 'active', $6)
       ON CONFLICT DO NOTHING`,
      [businessA, tenantA, legalA, businessB, tenantB, userA, legalB],
    );
    await admin.query(
      `INSERT INTO branches (id, tenant_id, business_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'AI Intelligence Branch A', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [branchA, tenantA, businessA, userA],
    );
    await admin.query(
      `INSERT INTO finance_invoices (id, tenant_id, amount, currency_code, description, scope_type, scope_id, owner_user_account_id) VALUES
        ($1, $2, 125000, 'NGN', 'Cement supplier invoice', 'business', $3, $4),
        ($5, $2, 50000, 'NGN', 'Branch diesel invoice', 'branch', $6, $4),
        ($7, $8, 90000, 'NGN', 'Other tenant invoice', 'business', $9, $4)
       ON CONFLICT DO NOTHING`,
      [
        invoiceBusiness,
        tenantA,
        businessA,
        userA,
        invoiceBranch,
        branchA,
        invoiceOtherTenant,
        tenantB,
        businessB,
      ],
    );
    await admin.query(
      `INSERT INTO audit_events (id, tenant_id, actor_user_account_id, action, object_type, object_id)
       VALUES ($1, $2, $3, 'workflow.task.approved', 'workflow_task', $4)
       ON CONFLICT DO NOTHING`,
      [auditEvent, tenantA, userA, invoiceBusiness],
    );
    await grant(admin, "ai_permission_grants", "ai.read", "business", businessA);
    await grant(admin, "ai_permission_grants", "ai.register_model", "business", businessA);
    await grant(admin, "ai_permission_grants", "ai.record_analysis", "business", businessA);
    await grant(admin, "finance_permission_grants", "finance.read", "business", businessA);
    await grant(admin, "evidence_permission_grants", "audit.read", "tenant", null);
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("AI intelligence HTTP persistence and source visibility (disposable PostgreSQL)", () => {
  let app: INestApplication;
  let admin: Client;
  const auth = () => `Bearer ${token(subjectA)}`;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed(admin);
    process.env.SUPABASE_JWT_SECRET = secret;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  it("lists only source types whose underlying read permission the actor holds at scope", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/ai/source-types")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(res.body.map((entry: { id: string }) => entry.id).sort()).toEqual(
      [
        "finance:finance_invoice",
        "finance:finance_journal",
        "finance:finance_payment",
        "finance:finance_budget",
        "finance:finance_commitment",
        "audit:audit_event",
      ].sort(),
    );
  });

  it("returns readable, scoped and tenant-isolated source records with formatted values", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/ai/source-records")
      .query({
        scopeType: "business",
        scopeId: businessA,
        sourceModule: "finance",
        sourceKind: "finance_invoice",
        q: "cement",
        limit: 25,
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: invoiceBusiness,
      label: "Cement supplier invoice",
    });
    expect(res.body[0].detail).toMatch(/^NGN 125,000\.00 · \d{2} \w{3} \d{4}$/);
    expect(JSON.stringify(res.body)).not.toContain(invoiceBranch);
    expect(JSON.stringify(res.body)).not.toContain(invoiceOtherTenant);

    const auditRes = await request(app.getHttpServer())
      .get("/api/v1/ai/source-records")
      .query({
        scopeType: "business",
        scopeId: businessA,
        sourceModule: "audit",
        sourceKind: "audit_event",
        limit: 25,
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(auditRes.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: auditEvent,
          label: "workflow.task.approved · workflow task",
        }),
      ]),
    );
  });

  it("refuses source records without the underlying module permission and rejects another tenant", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/ai/source-records")
      .query({
        scopeType: "business",
        scopeId: businessA,
        sourceModule: "inventory",
        sourceKind: "inventory_item",
        limit: 25,
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/ai/source-types")
      .query({ scopeType: "business", scopeId: businessB })
      .set("authorization", auth())
      .set("x-tenant-id", tenantB)
      .expect(403);
  });

  it("persists a model label, prompt version and analysis then lists the cited source without changing it", async () => {
    const modelRes = await request(app.getHttpServer())
      .post("/api/v1/ai/model-versions")
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .send({
        providerLabel: "Internal template",
        versionLabel: "v2",
        scopeType: "business",
        scopeId: businessA,
      })
      .expect(201);
    expect(modelRes.body).toEqual({ ok: true, id: expect.any(String) });

    const promptRes = await request(app.getHttpServer())
      .post("/api/v1/ai/prompt-versions")
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .send({
        modelVersionId: modelRes.body.id,
        promptText: "Separate assumptions, uncertainty and interpretation in plain language.",
        scopeType: "business",
        scopeId: businessA,
      })
      .expect(201);
    expect(promptRes.body).toEqual({ ok: true, id: expect.any(String) });

    const analysisRes = await request(app.getHttpServer())
      .post("/api/v1/ai/analyses")
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .send({
        analysisKind: "explanation",
        modelVersionId: modelRes.body.id,
        promptVersionId: promptRes.body.id,
        assumptions: "The ledger period is closed.",
        uncertainty: "One supplier statement has not arrived.",
        interpretation: "Payments were higher because two invoices were settled early.",
        sourceModule: "finance",
        sourceKind: "finance_invoice",
        sourceId: invoiceBusiness,
        scopeType: "business",
        scopeId: businessA,
      })
      .expect(201);
    expect(analysisRes.body).toEqual({ ok: true, id: expect.any(String) });

    const models = await request(app.getHttpServer())
      .get("/api/v1/operational/ai/model-versions")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(models.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: modelRes.body.id, provider_label: "Internal template" }),
      ]),
    );

    const prompts = await request(app.getHttpServer())
      .get("/api/v1/operational/ai/prompt-versions")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(prompts.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: promptRes.body.id,
          model_version_id: modelRes.body.id,
          scope_type: "business",
          scope_id: businessA,
        }),
      ]),
    );

    const analyses = await request(app.getHttpServer())
      .get("/api/v1/operational/ai/analyses")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(analyses.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: analysisRes.body.id,
          analysis_kind: "explanation",
          model_version_id: modelRes.body.id,
          prompt_version_id: promptRes.body.id,
        }),
      ]),
    );

    const sources = await request(app.getHttpServer())
      .get("/api/v1/operational/ai/analysis-sources")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(sources.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          analysis_id: analysisRes.body.id,
          source_module: "finance",
          source_kind: "finance_invoice",
          source_id: invoiceBusiness,
        }),
      ]),
    );

    const stored = await admin.query(
      "SELECT id, tenant_id, scope_type, scope_id FROM ai_analyses WHERE id = $1",
      [analysisRes.body.id],
    );
    expect(stored.rows).toEqual([
      { id: analysisRes.body.id, tenant_id: tenantA, scope_type: "business", scope_id: businessA },
    ]);

    const invoice = await admin.query(
      "SELECT amount::text, currency_code, description FROM finance_invoices WHERE id = $1",
      [invoiceBusiness],
    );
    expect(invoice.rows).toEqual([
      { amount: "125000.0000", currency_code: "NGN", description: "Cement supplier invoice" },
    ]);

    await request(app.getHttpServer())
      .get("/api/v1/operational/ai/analyses")
      .query({ scopeType: "business", scopeId: businessA })
      .set("authorization", auth())
      .set("x-tenant-id", tenantB)
      .expect(403);
  });
});
