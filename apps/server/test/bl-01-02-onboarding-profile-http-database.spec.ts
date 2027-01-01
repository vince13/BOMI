/**
 * BL-01 & BL-02 — Onboarding Completion, Identity Clarity & Organisation Profile Management
 * Dedicated Disposable PostgreSQL + Real NestJS HTTP + Direct RLS Enforcement Suite.
 *
 * Covers every requirement in Mandate §7:
 * - BL-01: Model A (new legal entity + existing legal entity), Model B (independent tenant),
 *   explicit activity selection & persistence, missing/invalid activity rejection, Model A
 *   initiating-owner activation without tenant access.manage_grants, idempotent retry &
 *   duplicate safety, cross-tenant isolation.
 * - BL-02: Tenant/Legal Entity/Business/Brand/Branch/Location profile PATCH, field ownership,
 *   partial update preservation, invalid/immutable field rejection, tenant vs business-scoped
 *   admin boundaries, sibling-business rejection, operating-context enforcement, cross-tenant
 *   rejection, disabled original-owner update regression, direct bomi_app SQL RLS enforcement
 *   independent of API guards, and scoped audit record verification.
 * - Combined Integration: BL-01 onboarded business immediately editable via BL-02, sibling
 *   business untouched, independent tenant isolated, and CI-03 activity management intact.
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

// Tenant 1 (Host group)
const tenant1 = "b1020001-0000-4000-8000-000000000001";
const le1 = "b1020001-0000-4000-8000-000000000010";
const bizA = "b1020001-0000-4000-8000-0000000000a1";
const bizB = "b1020001-0000-4000-8000-0000000000b1";
const brandA = "b1020001-0000-4000-8000-0000000000a2";
const branchA = "b1020001-0000-4000-8000-0000000000a3";
const locA = "b1020001-0000-4000-8000-0000000000a4";

// Tenant 2 (Existing unrelated tenant for cross-tenant isolation)
const tenant2 = "b1020002-0000-4000-8000-000000000002";
const le2 = "b1020002-0000-4000-8000-000000000010";
const bizT2 = "b1020002-0000-4000-8000-000000000020";

// Users
const tenantAdmin = "b1021001-0000-4000-8000-000000000001";
const modelAInitiator = "b1021001-0000-4000-8000-000000000002"; // holds shared.initiate_business_activation + workflow.submit ONLY (NO access.manage_grants)
const reviewerUser = "b1021001-0000-4000-8000-000000000003"; // independent workflow.approve
const clientAdminUser = "b1021001-0000-4000-8000-000000000004"; // designated bootstrap client admin
const bizAAdmin = "b1021001-0000-4000-8000-000000000005"; // access.manage_grants @ bizA ONLY
const ordinaryMember = "b1021001-0000-4000-8000-000000000006"; // active member with zero admin grants
const disabledOrigOwner = "b1021001-0000-4000-8000-000000000007"; // revoked membership original creator
const tenant2Admin = "b1022001-0000-4000-8000-000000000001";

const subTenantAdmin = "b102a001-0000-4000-8000-000000000001";
const subInitiator = "b102a001-0000-4000-8000-000000000002";
const subReviewer = "b102a001-0000-4000-8000-000000000003";
const subClientAdmin = "b102a001-0000-4000-8000-000000000004";
const subBizAAdmin = "b102a001-0000-4000-8000-000000000005";
const subOrdinary = "b102a001-0000-4000-8000-000000000006";
const subTenant2Admin = "b102a002-0000-4000-8000-000000000001";

const secret = process.env.SUPABASE_JWT_SECRET ?? "bl-01-02-test-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function jwt(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function authHeaders(sub: string, tenantId: string, operatingBusinessId?: string) {
  return {
    authorization: `Bearer ${jwt(sub)}`,
    "x-tenant-id": tenantId,
    ...(operatingBusinessId ? { "x-operating-business-id": operatingBusinessId } : {}),
  };
}

describeDb("BL-01 & BL-02 — Onboarding Completion, Identity Clarity & Profile Management", () => {
  let app: INestApplication;
  let admin: Client;
  let appClient: Client;
  const oldEnv = { ...process.env };

  // Tracked across integrated tests
  let modelANewLeBusinessId = "";
  let modelANewLeId = "";
  let modelBIndependentTenantId = "";
  let modelBIndependentBusinessId = "";

  jest.setTimeout(120_000);

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    appClient = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await appClient.connect();
    await seed();

    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;

    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await appClient?.end().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");

    await admin.query(
      `INSERT INTO tenants (id, legal_name, status, display_time_zone, display_time_zone_label) VALUES
         ($1, 'Host Holdings Group Ltd', 'active', 'Africa/Lagos', 'Nigeria'),
         ($2, 'Unrelated Tenant Two Ltd', 'active', 'Africa/Lagos', 'Nigeria')`,
      [tenant1, tenant2],
    );

    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $2, 'active'),
         ($3, $4, 'active'),
         ($5, $6, 'active'),
         ($7, $8, 'active'),
         ($9, $10, 'active'),
         ($11, $12, 'active'),
         ($13, NULL, 'disabled'),
         ($14, $15, 'active')`,
      [
        tenantAdmin, subTenantAdmin,
        modelAInitiator, subInitiator,
        reviewerUser, subReviewer,
        clientAdminUser, subClientAdmin,
        bizAAdmin, subBizAAdmin,
        ordinaryMember, subOrdinary,
        disabledOrigOwner,
        tenant2Admin, subTenant2Admin,
      ],
    );

    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $2, 'active'),
         ($1, $3, 'active'),
         ($1, $4, 'active'),
         ($1, $5, 'active'),
         ($1, $6, 'active'),
         ($1, $7, 'active'),
         ($1, $8, 'revoked'),
         ($9, $10, 'active')`,
      [
        tenant1,
        tenantAdmin,
        modelAInitiator,
        reviewerUser,
        clientAdminUser,
        bizAAdmin,
        ordinaryMember,
        disabledOrigOwner,
        tenant2,
        tenant2Admin,
      ],
    );

    // Seed LE1 and BizA owned by disabledOrigOwner to prove BL-02 works even when original creator is disabled!
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, registration_number, jurisdiction, status, owner_user_account_id) VALUES
         ($1, $2, 'Host Primary Legal Entity Ltd', 'RC-100001', 'Nigeria', 'active', $3),
         ($4, $5, 'Tenant Two Legal Entity Ltd', 'RC-200002', 'Nigeria', 'active', $6)`,
      [le1, tenant1, disabledOrigOwner, le2, tenant2, tenant2Admin],
    );

    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, profile_summary, contact_email, contact_phone, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Bakery Operations', 'Original bakery summary', 'alpha@host.example', '+2348000000001', 'active', $4),
         ($5, $2, $3, 'Beta Sibling Operations', 'Untouched sibling summary', 'beta@host.example', '+2348000000002', 'active', $6),
         ($7, $8, $9, 'Tenant Two Business', 'T2 summary', 't2@other.example', '+2348000000009', 'active', $10)`,
      [bizA, tenant1, le1, disabledOrigOwner, bizB, tenantAdmin, bizT2, tenant2, le2, tenant2Admin],
    );

    await admin.query(
      `INSERT INTO brands (id, tenant_id, business_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Alpha Original Brand', 'active', $4)`,
      [brandA, tenant1, bizA, disabledOrigOwner],
    );
    await admin.query(
      `INSERT INTO branches (id, tenant_id, business_id, brand_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, $4, 'Alpha Main Branch', 'active', $5)`,
      [branchA, tenant1, bizA, brandA, disabledOrigOwner],
    );
    await admin.query(
      `INSERT INTO locations (id, tenant_id, branch_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Alpha Flagship Site', 'active', $4)`,
      [locA, tenant1, branchA, disabledOrigOwner],
    );

    await admin.query(
      `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id) VALUES
         ($1, 'food_and_beverage', 'business', $2, 'active', $3),
         ($1, 'construction', 'business', $4, 'active', $3)`,
      [tenant1, bizA, tenantAdmin, bizB],
    );

    const permId = async (code: string) => {
      const r = await admin.query<{ id: string }>(`SELECT id FROM permissions WHERE code = $1`, [code]);
      return r.rows[0]!.id;
    };
    const pManage = await permId("access.manage_grants");
    const pInitiate = await permId("shared.initiate_business_activation");
    const pWfRead = await permId("workflow.read");
    const pWfSubmit = await permId("workflow.submit");
    const pWfApprove = await permId("workflow.approve");

    // Access grants
    await admin.query(
      `INSERT INTO access_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
       VALUES
         ($1, $2, $3, 'tenant', NULL, 'active', $2, 'test_seed'),
         ($1, $4, $5, 'tenant', NULL, 'active', $2, 'test_seed'),
         ($1, $6, $3, 'business', $7, 'active', $2, 'test_seed'),
         ($8, $9, $3, 'tenant', NULL, 'active', $9, 'test_seed')`,
      [tenant1, tenantAdmin, pManage, modelAInitiator, pInitiate, bizAAdmin, bizA, tenant2, tenant2Admin],
    );

    // Workflow grants for onboarding in tenant1
    await admin.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'tenant', NULL, 'active', $4),
         ($1, $2, $5, 'tenant', NULL, 'active', $4),
         ($1, $6, $3, 'tenant', NULL, 'active', $4),
         ($1, $6, $7, 'tenant', NULL, 'active', $4),
         ($1, $4, $3, 'tenant', NULL, 'active', $4),
         ($1, $4, $5, 'tenant', NULL, 'active', $4)`,
      [tenant1, modelAInitiator, pWfRead, tenantAdmin, pWfSubmit, reviewerUser, pWfApprove],
    );

    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  // ---------------------------------------------------------------------------
  // PART 1: BL-01 — Onboarding Completion & Identity Clarity
  // ---------------------------------------------------------------------------
  describe("BL-01 — Model A, Model B, Activities & Activation", () => {
    it("1. Model A (new legal entity under existing tenant): initiator activates with shared.initiate_business_activation and explicit construction activity", async () => {
      // Create & confirm Model A activation request
      const reqRes = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subInitiator, tenant1))
        .send({ arrangement: "model_a" })
        .expect(201);
      const activationRequestId = reqRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationRequestId}/confirm-owner`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);

      // List returns caller's activation request
      const listRes = await request(app.getHttpServer())
        .get("/api/v1/business-activations")
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);
      expect((listRes.body as Array<{ id: string }>).some((r) => r.id === activationRequestId)).toBe(true);

      // Create onboarding session & link (idempotent on repeat; conflict on different session)
      const sessionRes = await request(app.getHttpServer())
        .post("/api/v1/onboarding")
        .set(authHeaders(subInitiator, tenant1))
        .send({
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            arrangement: "model_a",
            business: {
              legalName: "Gamma Civil Engineering Ltd",
              operatingName: "Gamma Civil Works",
              registrationNumber: "RC-991001",
              jurisdiction: "Nigeria",
              profile: "Civil infrastructure subsidiary",
            },
            ownerContact: {
              name: "Gamma Director",
              email: "gamma@host.example",
              phone: "+2348099990001",
            },
            proposedLocation: { name: "Abuja Yard" },
            activation: {
              bootstrapAdminUserAccountId: clientAdminUser,
              industryModules: ["construction"],
            },
          },
        })
        .expect(201);
      const sessionId = sessionRes.body.id as string;

      const link1 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationRequestId}/link-onboarding`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ onboardingSessionId: sessionId })
        .expect(200);
      expect(link1.body.ok).toBe(true);

      // Idempotent repeat link
      const link2 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationRequestId}/link-onboarding`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ onboardingSessionId: sessionId })
        .expect(200);
      expect(link2.body.idempotent).toBe(true);

      // GET onboarding session exposes linked business_activation metadata for PWA canActivate alignment
      const fetched = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${sessionId}`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);
      expect(fetched.body.business_activation).toMatchObject({
        id: activationRequestId,
        arrangement: "model_a",
        initiator_user_account_id: modelAInitiator,
      });
      expect(fetched.body.business_activation.owner_confirmed_at).toBeTruthy();

      // Submit & independent reviewer approve
      const submitRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/submit`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ expectedRevision: 1 })
        .expect(201);
      const revisionId = submitRes.body.revisionId as string;

      await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/approve`)
        .set(authHeaders(subReviewer, tenant1))
        .send({ revisionId, reason: "Approved for Model A launch" })
        .expect(201);

      const approvedSession = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${sessionId}`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);

      // Initiator activates WITHOUT tenant access.manage_grants (using shared.initiate_business_activation)
      const actRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ expectedRevision: Number(approvedSession.body.revision) })
        .expect(200);
      expect(actRes.body.status).toBe("activated");
      expect(actRes.body.idempotent).toBe(false);
      modelANewLeId = actRes.body.legalEntityId as string;
      modelANewLeBusinessId = actRes.body.businessId as string;

      // Duplicate/retry activation is idempotent and does NOT create duplicate businesses/LEs
      const retryRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ expectedRevision: Number(approvedSession.body.revision) })
        .expect(200);
      expect(retryRes.body.idempotent).toBe(true);
      expect(retryRes.body.businessId).toBe(modelANewLeBusinessId);
      expect(retryRes.body.legalEntityId).toBe(modelANewLeId);

      // Verify exact activity persisted (construction ONLY — NO silent F&B default!)
      const acts = await admin.query<{ module_code: string; status: string }>(
        `SELECT module_code, status FROM industry_module_activations
          WHERE tenant_id = $1 AND scope_type = 'business' AND scope_id = $2`,
        [tenant1, modelANewLeBusinessId],
      );
      expect(acts.rows).toEqual([{ module_code: "construction", status: "active" }]);

      // Verify profile fields carried from onboarding draft onto live LE & Business
      const leRow = await admin.query<{ name: string; registration_number: string; jurisdiction: string }>(
        `SELECT name, registration_number, jurisdiction FROM legal_entities WHERE id = $1`,
        [modelANewLeId],
      );
      expect(leRow.rows[0]).toEqual({
        name: "Gamma Civil Engineering Ltd",
        registration_number: "RC-991001",
        jurisdiction: "Nigeria",
      });
      const bizRow = await admin.query<{
        name: string;
        profile_summary: string;
        contact_email: string;
        contact_phone: string;
      }>(
        `SELECT name, profile_summary, contact_email, contact_phone FROM businesses WHERE id = $1`,
        [modelANewLeBusinessId],
      );
      expect(bizRow.rows[0]).toEqual({
        name: "Gamma Civil Works",
        profile_summary: "Civil infrastructure subsidiary",
        contact_email: "gamma@host.example",
        contact_phone: "+2348099990001",
      });
    });

    it("2. Model A (multiple businesses under ONE existing legal entity): reuses existingLegalEntityId without creating duplicate LE", async () => {
      const reqRes = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subInitiator, tenant1))
        .send({ arrangement: "model_a" })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${reqRes.body.id}/confirm-owner`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);

      const sessionRes = await request(app.getHttpServer())
        .post("/api/v1/onboarding")
        .set(authHeaders(subInitiator, tenant1))
        .send({
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            arrangement: "model_a",
            business: {
              existingLegalEntityId: le1,
              legalName: "Host Primary Legal Entity Ltd",
              operatingName: "Delta Catering Division",
            },
            proposedLocation: { name: "Lagos Kitchen 2" },
            activation: {
              bootstrapAdminUserAccountId: clientAdminUser,
              industryModules: ["food_and_beverage", "hospitality"],
            },
          },
        })
        .expect(201);
      const sessionId = sessionRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${reqRes.body.id}/link-onboarding`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ onboardingSessionId: sessionId })
        .expect(200);

      const submitRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/submit`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ expectedRevision: 1 })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/approve`)
        .set(authHeaders(subReviewer, tenant1))
        .send({ revisionId: submitRes.body.revisionId })
        .expect(201);

      const approved = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${sessionId}`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);

      const actRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ expectedRevision: Number(approved.body.revision) })
        .expect(200);

      // Reused le1 — did NOT create a duplicate legal entity!
      expect(actRes.body.legalEntityId).toBe(le1);

      // Persisted BOTH selected activities
      const acts = await admin.query<{ module_code: string }>(
        `SELECT module_code FROM industry_module_activations
          WHERE tenant_id = $1 AND scope_type = 'business' AND scope_id = $2
          ORDER BY module_code`,
        [tenant1, actRes.body.businessId],
      );
      expect(acts.rows.map((r) => r.module_code)).toEqual(["food_and_beverage", "hospitality"]);
    });

    it("3. Rejects activation when business activities are empty or invalid (no silent F&B default)", async () => {
      const sessionRes = await request(app.getHttpServer())
        .post("/api/v1/onboarding")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            business: { legalName: "No Activities Co Ltd", operatingName: "No Activities" },
            proposedLocation: { name: "Site 1" },
            activation: { bootstrapAdminUserAccountId: clientAdminUser, industryModules: [] },
          },
        })
        .expect(201);
      const sessionId = sessionRes.body.id as string;

      const submitRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/submit`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ expectedRevision: 1 })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/approve`)
        .set(authHeaders(subReviewer, tenant1))
        .send({ revisionId: submitRes.body.revisionId })
        .expect(201);

      const approved = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${sessionId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);

      const failRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ expectedRevision: Number(approved.body.revision) })
        .expect(400);
      expect(failRes.body.code).toBe("industry_modules_required");
    });

    it("4. Model B (independent tenant): provisions separate tenant idempotently with owner onboarding bootstrap and completes full activation", async () => {
      const reqRes = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subInitiator, tenant1))
        .send({ arrangement: "model_b" })
        .expect(201);
      const requestId = reqRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${requestId}/confirm-owner`)
        .set(authHeaders(subInitiator, tenant1))
        .expect(200);

      const prov1 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${requestId}/provision-independent`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ legalName: "Independent Ventures Ltd" })
        .expect(200);
      modelBIndependentTenantId = prov1.body.provisionedTenantId as string;
      expect(modelBIndependentTenantId).toBeTruthy();
      expect(modelBIndependentTenantId).not.toBe(tenant1);

      // Idempotent repeat does NOT create a duplicate tenant
      const prov2 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${requestId}/provision-independent`)
        .set(authHeaders(subInitiator, tenant1))
        .send({ legalName: "Independent Ventures Ltd" })
        .expect(200);
      expect(prov2.body.idempotent).toBe(true);
      expect(prov2.body.provisionedTenantId).toBe(modelBIndependentTenantId);

      // Verify initiating owner has access.manage_grants + workflow.read + workflow.submit
      // and does NOT have workflow.approve (no self-approval) in the new tenant
      const eff = await request(app.getHttpServer())
        .get("/api/v1/operational/effective-permissions")
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .expect(200);
      const codes = (eff.body as Array<{ code: string }>).map((r) => r.code);
      expect(codes).toContain("access.manage_grants");
      expect(codes).toContain("workflow.submit");
      expect(codes).not.toContain("workflow.approve");

      // Add an independent reviewer & client admin in the new tenant
      await admin.query("BEGIN");
      await admin.query("SET session_replication_role = replica");
      await admin.query(
        `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
           ($1, $2, 'active'), ($1, $3, 'active')`,
        [modelBIndependentTenantId, reviewerUser, clientAdminUser],
      );
      const pApprove = (
        await admin.query<{ id: string }>(`SELECT id FROM permissions WHERE code = 'workflow.approve'`)
      ).rows[0]!.id;
      await admin.query(
        `INSERT INTO workflow_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'tenant', NULL, 'active', $4)`,
        [modelBIndependentTenantId, reviewerUser, pApprove, modelAInitiator],
      );
      await admin.query("SET session_replication_role = origin");
      await admin.query("COMMIT");

      // Create onboarding session directly inside the new independent tenant, select hospitality, submit, approve, activate!
      const indSession = await request(app.getHttpServer())
        .post("/api/v1/onboarding")
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .send({
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            arrangement: "model_b",
            business: {
              legalName: "Independent Ventures Ltd",
              operatingName: "Independent Boutique Hotel",
            },
            proposedLocation: { name: "Victoria Island Suites" },
            activation: {
              bootstrapAdminUserAccountId: clientAdminUser,
              industryModules: ["hospitality"],
            },
          },
        })
        .expect(201);
      const indSessionId = indSession.body.id as string;

      const subRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${indSessionId}/submit`)
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .send({ expectedRevision: 1 })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${indSessionId}/approve`)
        .set(authHeaders(subReviewer, modelBIndependentTenantId))
        .send({ revisionId: subRes.body.revisionId })
        .expect(201);

      const approvedInd = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${indSessionId}`)
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .expect(200);

      const actInd = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${indSessionId}/activate`)
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .send({ expectedRevision: Number(approvedInd.body.revision) })
        .expect(200);
      expect(actInd.body.status).toBe("activated");
      modelBIndependentBusinessId = actInd.body.businessId as string;

      // Host tenant cannot see the independent business
      const hostBizList = await request(app.getHttpServer())
        .get("/api/v1/organisation/businesses")
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);
      expect(
        (hostBizList.body as Array<{ id: string }>).some((b) => b.id === modelBIndependentBusinessId),
      ).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // PART 2: BL-02 — Organisational & Business Profile Management
  // ---------------------------------------------------------------------------
  describe("BL-02 — Profile PATCH, Scope Isolation, Disabled Owner & Direct RLS", () => {
    it("5. Tenant profile PATCH updates legalName/timezone with partial update preservation & rejects immutable fields", async () => {
      // Reject immutable status field
      await request(app.getHttpServer())
        .patch("/api/v1/organisation/tenant")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ legalName: "Bad Attempt", status: "suspended" })
        .expect(400);

      // Reject invalid timezone
      await request(app.getHttpServer())
        .patch("/api/v1/organisation/tenant")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ displayTimeZone: "Mars/Olympus" })
        .expect(400);

      // Partial update legalName preserves timezone
      const updated = await request(app.getHttpServer())
        .patch("/api/v1/organisation/tenant")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ legalName: "Host Holdings International Ltd" })
        .expect(200);
      expect(updated.body.legal_name).toBe("Host Holdings International Ltd");
      expect(updated.body.display_time_zone).toBe("Africa/Lagos");
      expect(updated.body.display_time_zone_label).toBe("Nigeria");

      // Business-scoped admin and ordinary member are rejected (403)
      await request(app.getHttpServer())
        .patch("/api/v1/organisation/tenant")
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ legalName: "Unauthorized Rename" })
        .expect(403);
      await request(app.getHttpServer())
        .patch("/api/v1/organisation/tenant")
        .set(authHeaders(subOrdinary, tenant1))
        .send({ legalName: "Unauthorized Rename" })
        .expect(403);
    });

    it("6. Legal entity & Business profile PATCH succeed even when original owner_user_account_id is disabled/revoked", async () => {
      // le1 & bizA are owned by disabledOrigOwner (revoked membership + disabled account)
      const lePatch = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/legal-entities/${le1}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ registrationNumber: "RC-100001-UPDATED" })
        .expect(200);
      expect(lePatch.body.name).toBe("Host Primary Legal Entity Ltd"); // preserved!
      expect(lePatch.body.registration_number).toBe("RC-100001-UPDATED");
      expect(lePatch.body.jurisdiction).toBe("Nigeria"); // preserved!

      // Business-scoped admin edits own business (bizA) — partial update preserves untouched fields!
      const bizPatch = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizA}`)
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ name: "Alpha Artisan Bakery", contactPhone: "+2348011112222" })
        .expect(200);
      expect(bizPatch.body.name).toBe("Alpha Artisan Bakery");
      expect(bizPatch.body.profile_summary).toBe("Original bakery summary"); // preserved!
      expect(bizPatch.body.contact_email).toBe("alpha@host.example"); // preserved!
      expect(bizPatch.body.contact_phone).toBe("+2348011112222");

      // Business-scoped admin can also rename own brand/branch/location
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/brands/${brandA}`)
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ name: "Alpha Artisan Brand" })
        .expect(200);
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/branches/${branchA}`)
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ name: "Alpha Victoria Island Branch" })
        .expect(200);
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/locations/${locA}`)
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ name: "Alpha VI Kitchen" })
        .expect(200);
    });

    it("7. Enforces sibling-business rejection, operating-context mismatch, legal-entity boundary & cross-tenant rejection", async () => {
      // Business A admin CANNOT edit legal entity
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/legal-entities/${le1}`)
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .send({ name: "Unauthorized LE Rename" })
        .expect(403);

      // Business A admin CANNOT edit sibling Business B (even without operating-business header)
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizB}`)
        .set(authHeaders(subBizAAdmin, tenant1))
        .send({ name: "Unauthorized Sibling Rename" })
        .expect(403);

      // Tenant admin operating in Business A CANNOT edit sibling Business B via client-supplied ID
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizB}`)
        .set(authHeaders(subTenantAdmin, tenant1, bizA))
        .send({ name: "Cross-Context Attempt" })
        .expect(403);

      // Cross-tenant IDs return non-disclosing 404
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizT2}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ name: "Cross-Tenant Attempt" })
        .expect(404);
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/legal-entities/${le2}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ name: "Cross-Tenant LE Attempt" })
        .expect(404);

      // Ordinary member rejected (403)
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizA}`)
        .set(authHeaders(subOrdinary, tenant1))
        .send({ name: "Ordinary Attempt" })
        .expect(403);

      // Sibling Business B remained completely unchanged
      const siblingCheck = await admin.query<{ name: string; profile_summary: string }>(
        `SELECT name, profile_summary FROM businesses WHERE id = $1`,
        [bizB],
      );
      expect(siblingCheck.rows[0]).toEqual({
        name: "Beta Sibling Operations",
        profile_summary: "Untouched sibling summary",
      });
    });

    it("8. Database RLS and triggers independently block unauthorised updates, cross-business updates & status/parent mutation via raw bomi_app SQL", async () => {
      // Helper executing raw SQL as bomi_app inside a transaction with session settings
      async function runAsApp(
        tenantId: string,
        userId: string,
        operatingBizId: string | null,
        sql: string,
        params: unknown[],
      ) {
        await appClient.query("BEGIN");
        try {
          await appClient.query("SET LOCAL ROLE bomi_app");
          await appClient.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
          await appClient.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
          await appClient.query(
            "SELECT set_config('bomi.operating_business_id', $1, true)",
            [operatingBizId ?? ""],
          );
          const result = await appClient.query(sql, params);
          await appClient.query("ROLLBACK");
          return result;
        } catch (err) {
          await appClient.query("ROLLBACK");
          throw err;
        }
      }

      // Ordinary member updates 0 rows on businesses & tenants (RLS denies)
      const ordBiz = await runAsApp(
        tenant1,
        ordinaryMember,
        null,
        `UPDATE businesses SET name = 'Direct Hack' WHERE id = $1`,
        [bizA],
      );
      expect(ordBiz.rowCount).toBe(0);

      const ordTenant = await runAsApp(
        tenant1,
        ordinaryMember,
        null,
        `UPDATE tenants SET legal_name = 'Direct Hack' WHERE id = $1`,
        [tenant1],
      );
      expect(ordTenant.rowCount).toBe(0);

      // Business A admin updates 0 rows on sibling Business B & Legal Entity & Tenant (RLS denies)
      const sibAttempt = await runAsApp(
        tenant1,
        bizAAdmin,
        null,
        `UPDATE businesses SET name = 'Direct Sibling Hack' WHERE id = $1`,
        [bizB],
      );
      expect(sibAttempt.rowCount).toBe(0);

      const leAttempt = await runAsApp(
        tenant1,
        bizAAdmin,
        null,
        `UPDATE legal_entities SET name = 'Direct LE Hack' WHERE id = $1`,
        [le1],
      );
      expect(leAttempt.rowCount).toBe(0);

      // Tenant admin CANNOT mutate tenants.status as bomi_app (column-level privilege denies with 42501)
      await expect(
        runAsApp(
          tenant1,
          tenantAdmin,
          null,
          `UPDATE tenants SET status = 'suspended' WHERE id = $1`,
          [tenant1],
        ),
      ).rejects.toMatchObject({ code: "42501" });

      // Tenant admin CANNOT mutate businesses.status or businesses.legal_entity_id as bomi_app (immutability trigger denies with 42501)
      await expect(
        runAsApp(
          tenant1,
          tenantAdmin,
          null,
          `UPDATE businesses SET status = 'archived' WHERE id = $1`,
          [bizA],
        ),
      ).rejects.toMatchObject({ code: "42501" });

      // Attempting to reassign owner_user_account_id to an inactive user still fails with 23514!
      await expect(
        runAsApp(
          tenant1,
          tenantAdmin,
          null,
          `UPDATE businesses SET owner_user_account_id = $1 WHERE id = $2`,
          [disabledOrigOwner, bizB],
        ),
      ).rejects.toMatchObject({ code: "23514" });
    });

    it("9. Records material field-diff audit evidence and scopes profile-history strictly by admin boundary", async () => {
      const tenantHist = await request(app.getHttpServer())
        .get("/api/v1/organisation/profile-history")
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);
      const tenantEvents = tenantHist.body as Array<{
        object_type: string;
        object_id: string;
        payload: { changed_fields?: string[]; previous_values?: Record<string, unknown> };
      }>;
      const tenantUpdate = tenantEvents.find((e) => e.object_type === "tenants");
      expect(tenantUpdate).toBeTruthy();
      expect(tenantUpdate!.payload.changed_fields).toContain("legal_name");
      expect(tenantUpdate!.payload.previous_values?.legal_name).toBe("Host Holdings Group Ltd");

      const leUpdate = tenantEvents.find(
        (e) => e.object_type === "legal_entities" && e.object_id === le1,
      );
      expect(leUpdate?.payload.changed_fields).toContain("registration_number");
      expect(leUpdate?.payload.previous_values?.registration_number).toBe("RC-100001");

      // Business A admin sees Business A's audit history, NOT tenant or legal_entity audit history!
      const bizAHist = await request(app.getHttpServer())
        .get("/api/v1/organisation/profile-history")
        .set(authHeaders(subBizAAdmin, tenant1, bizA))
        .expect(200);
      const bizAEvents = bizAHist.body as Array<{ object_type: string; object_id: string }>;
      expect(bizAEvents.some((e) => e.object_type === "businesses" && e.object_id === bizA)).toBe(
        true,
      );
      expect(bizAEvents.some((e) => e.object_type === "tenants")).toBe(false);
      expect(bizAEvents.some((e) => e.object_type === "legal_entities")).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // PART 3: Combined Integration Regression (BL-01 + BL-02 + CI-03)
  // ---------------------------------------------------------------------------
  describe("Combined Integration — BL-01 → BL-02 → CI-03 seamless lifecycle", () => {
    it("10. Newly onboarded BL-01 business is immediately editable via BL-02 and supports CI-03 activity management with full sibling/cross-tenant isolation", async () => {
      // Edit the newly created BL-01 Model A business profile via BL-02 immediately after activation
      // (tenant-root admin at tenant scope — no unauthorised operational X-Bomi-Business-Id needed)
      const patched = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${modelANewLeBusinessId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({
          name: "Gamma Civil & Structural Works",
          profileSummary: "Updated post-activation profile",
        })
        .expect(200);
      expect(patched.body.name).toBe("Gamma Civil & Structural Works");
      expect(patched.body.contact_email).toBe("gamma@host.example");

      // Edit its newly created legal entity too
      const patchedLe = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/legal-entities/${modelANewLeId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ jurisdiction: "Federal Republic of Nigeria" })
        .expect(200);
      expect(patchedLe.body.name).toBe("Gamma Civil Engineering Ltd");
      expect(patchedLe.body.jurisdiction).toBe("Federal Republic of Nigeria");

      // Verify sibling businesses under the same tenant remained completely unchanged
      const siblingCheck = await admin.query<{ id: string; name: string }>(
        `SELECT id, name FROM businesses WHERE id IN ($1, $2)`,
        [bizA, bizB],
      );
      const siblingMap = new Map(siblingCheck.rows.map((r) => [r.id, r.name]));
      expect(siblingMap.get(bizA)).toBe("Alpha Artisan Bakery");
      expect(siblingMap.get(bizB)).toBe("Beta Sibling Operations");

      // CI-03 post-activation activity management works on the newly onboarded business:
      // register hospitality alongside construction, then withdraw hospitality
      const addAct = await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({
          moduleCode: "hospitality",
          scopeType: "business",
          scopeId: modelANewLeBusinessId,
        })
        .expect(201);
      expect(addAct.body.status).toBe("active");

      const withdrawAct = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${addAct.body.id}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ status: "withdrawn" })
        .expect(200);
      expect(withdrawAct.body.status).toBe("withdrawn");

      // Independent Model B business can be edited inside its own tenant and stays isolated from tenant1
      const indPatch = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${modelBIndependentBusinessId}`)
        .set(authHeaders(subInitiator, modelBIndependentTenantId))
        .send({ name: "Independent Luxury Boutique Hotel" })
        .expect(200);
      expect(indPatch.body.name).toBe("Independent Luxury Boutique Hotel");

      // Host tenant still cannot touch Model B independent business
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${modelBIndependentBusinessId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ name: "Cross-Tenant Hack" })
        .expect(404);
    });
  });

  // ---------------------------------------------------------------------------
  // PART 4: BL01-PROD-001 Remediation (Option A — Tenant-root access.manage_grants)
  // ---------------------------------------------------------------------------
  describe("BL01-PROD-001 (Option A) — Tenant-root access.manage_grants activation authority", () => {
    it("11. Positive Model A: tenant-root access.manage_grants holder (WITHOUT shared.initiate_business_activation) completes full Model A initiation, confirmation, linking, activation, starter grants & idempotency", async () => {
      // Confirm tenantAdmin does NOT hold shared.initiate_business_activation in DB
      const legacyCheck = await admin.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
           FROM access_permission_grants AS g
           JOIN permissions AS p ON p.id = g.permission_id
          WHERE g.tenant_id = $1
            AND g.actor_user_account_id = $2
            AND p.code = 'shared.initiate_business_activation'
            AND g.status = 'active'`,
        [tenant1, tenantAdmin],
      );
      expect(legacyCheck.rows[0]?.cnt).toBe(0);

      // Initiate Model A using tenant-root access.manage_grants only
      const created = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ arrangement: "model_a" })
        .expect(201);
      const activationId = created.body.id as string;
      expect(activationId).toBeTruthy();

      // Confirm owner + idempotent repeat + audit record
      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);

      const confirmAudit = await admin.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
           FROM audit_events
          WHERE tenant_id = $1
            AND actor_user_account_id = $2
            AND action = 'business_activation_owner_confirmed'
            AND object_id = $3::uuid`,
        [tenant1, tenantAdmin, activationId],
      );
      expect(confirmAudit.rows[0]?.cnt).toBe(1);

      // Create onboarding session reusing existing LE & link idempotently
      const sessionRes = await request(app.getHttpServer())
        .post("/api/v1/onboarding")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({
          scopeType: "tenant",
          scopeId: null,
          draftContent: {
            arrangement: "model_a",
            business: {
              existingLegalEntityId: le1,
              legalName: "Host Primary Legal Entity Ltd",
              operatingName: "Option A Model A Logistics",
            },
            proposedLocation: { name: "Port Harcourt Depot" },
            activation: {
              bootstrapAdminUserAccountId: clientAdminUser,
              industryModules: ["construction"],
            },
          },
        })
        .expect(201);
      const sessionId = sessionRes.body.id as string;

      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/link-onboarding`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ onboardingSessionId: sessionId })
        .expect(200);
      const linkRetry = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/link-onboarding`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ onboardingSessionId: sessionId })
        .expect(200);
      expect(linkRetry.body.idempotent).toBe(true);

      // Submit, independent reviewer approve, activate + idempotent retry
      const submitRes = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/submit`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ expectedRevision: 1 })
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/approve`)
        .set(authHeaders(subReviewer, tenant1))
        .send({ revisionId: submitRes.body.revisionId, reason: "Option A Model A approval" })
        .expect(201);
      const approved = await request(app.getHttpServer())
        .get(`/api/v1/onboarding/${sessionId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);

      const act1 = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ expectedRevision: Number(approved.body.revision) })
        .expect(200);
      expect(act1.body.status).toBe("activated");
      expect(act1.body.legalEntityId).toBe(le1);
      const newBizId = act1.body.businessId as string;

      const act2 = await request(app.getHttpServer())
        .post(`/api/v1/onboarding/${sessionId}/activate`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ expectedRevision: Number(approved.body.revision) })
        .expect(200);
      expect(act2.body.idempotent).toBe(true);
      expect(act2.body.businessId).toBe(newBizId);

      // Verify Model A activation request transitioned to active & starter grants wrote cleanly
      const reqState = await admin.query<{ status: string }>(
        `SELECT status FROM business_activation_requests WHERE id = $1::uuid`,
        [activationId],
      );
      expect(reqState.rows[0]?.status).toBe("active");
      const starterGrants = await admin.query<{ code: string }>(
        `SELECT p.code FROM inventory_permission_grants g JOIN permissions p ON p.id = g.permission_id
          WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.scope_id = $3 AND g.status = 'active'
         UNION ALL
         SELECT p.code FROM workforce_permission_grants g JOIN permissions p ON p.id = g.permission_id
          WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.scope_id = $3 AND g.status = 'active'
         ORDER BY 1`,
        [tenant1, tenantAdmin, newBizId],
      );
      expect(starterGrants.rows.map((r) => r.code)).toEqual(["inventory.read", "workforce.read"]);
    });

    it("12. Positive Model B: tenant-root access.manage_grants holder (WITHOUT shared.initiate_business_activation) provisions independent tenant idempotently with audited bootstrap permissions", async () => {
      const created = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ arrangement: "model_b" })
        .expect(201);
      const activationId = created.body.id as string;

      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .expect(200);

      const prov1 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/provision-independent`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ legalName: "Option A Independent Holdings Ltd" })
        .expect(200);
      const newTenantId = prov1.body.provisionedTenantId as string;
      expect(newTenantId).toBeTruthy();
      expect(newTenantId).not.toBe(tenant1);

      // Idempotent retry returns the exact same tenant and does not create duplicates
      const prov2 = await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${activationId}/provision-independent`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ legalName: "Option A Independent Holdings Ltd" })
        .expect(200);
      expect(prov2.body.idempotent).toBe(true);
      expect(prov2.body.provisionedTenantId).toBe(newTenantId);

      // Audit record written in host tenant
      const provAudit = await admin.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
           FROM audit_events
          WHERE tenant_id = $1
            AND actor_user_account_id = $2
            AND action = 'independent_tenant_provisioned'
            AND object_id = $3::uuid`,
        [tenant1, tenantAdmin, newTenantId],
      );
      expect(provAudit.rows[0]?.cnt).toBe(1);

      // Owner bootstrap permissions inside the newly provisioned independent tenant
      const eff = await request(app.getHttpServer())
        .get("/api/v1/operational/effective-permissions")
        .set(authHeaders(subTenantAdmin, newTenantId))
        .expect(200);
      const codes = (eff.body as Array<{ code: string }>).map((r) => r.code);
      expect(codes).toContain("access.manage_grants");
      expect(codes).toContain("workflow.read");
      expect(codes).toContain("workflow.submit");
      expect(codes).not.toContain("workflow.approve");
    });

    it("13. Negative HTTP & direct PostgreSQL RLS/function security probes: business-scoped admin, ordinary member, unauthenticated, cross-tenant, operating-business elevation, and revoked grant all denied", async () => {
      async function withAppActor(
        targetTenantId: string,
        actorUserAccountId: string,
        work: (c: Client) => Promise<void>,
      ): Promise<void> {
        await appClient.query("BEGIN");
        await appClient.query("SET LOCAL ROLE bomi_app");
        await appClient.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [targetTenantId]);
        await appClient.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [actorUserAccountId]);
        try {
          await work(appClient);
          await appClient.query("COMMIT");
        } catch (err) {
          await appClient.query("ROLLBACK");
          throw err;
        }
      }

      // A. Business-scoped access.manage_grants DENIED Model A & Model B (with and without operating-business header)
      for (const arrangement of ["model_a", "model_b"] as const) {
        await request(app.getHttpServer())
          .post("/api/v1/business-activations")
          .set(authHeaders(subBizAAdmin, tenant1))
          .send({ arrangement })
          .expect(403);
        await request(app.getHttpServer())
          .post("/api/v1/business-activations")
          .set(authHeaders(subBizAAdmin, tenant1, bizA))
          .send({ arrangement })
          .expect(403);
      }

      // B. Ordinary member DENIED Model A & Model B
      for (const arrangement of ["model_a", "model_b"] as const) {
        await request(app.getHttpServer())
          .post("/api/v1/business-activations")
          .set(authHeaders(subOrdinary, tenant1))
          .send({ arrangement })
          .expect(403);
      }

      // C. Unauthenticated requests DENIED (401)
      await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set("x-tenant-id", tenant1)
        .send({ arrangement: "model_a" })
        .expect(401);

      // D. Cross-tenant admin (holds tenant-root access.manage_grants in tenant2 ONLY) DENIED in tenant1
      await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subTenant2Admin, tenant1))
        .send({ arrangement: "model_b" })
        .expect(403);

      // E. Direct PostgreSQL bomi_app RLS & SECURITY DEFINER probes:
      //    - Business-scoped admin cannot insert into business_activation_requests OR call provision_independent_tenant_for_initiator
      await expect(
        withAppActor(tenant1, bizAAdmin, async (c) => {
          await c.query(
            `INSERT INTO public.business_activation_requests (initiator_user_account_id, arrangement, host_tenant_id, status)
             VALUES ($1::uuid, 'model_a', $2::uuid, 'draft')`,
            [bizAAdmin, tenant1],
          );
        }),
      ).rejects.toThrow(/row-level security/i);

      await expect(
        withAppActor(tenant1, bizAAdmin, async (c) => {
          await c.query(`SELECT bomi.provision_independent_tenant_for_initiator('Bypass Biz Admin Ltd')`);
        }),
      ).rejects.toThrow(/business activation is not granted/i);

      //    - Cross-tenant admin cannot provision using tenant1 context
      await expect(
        withAppActor(tenant1, tenant2Admin, async (c) => {
          await c.query(`SELECT bomi.provision_independent_tenant_for_initiator('Cross Tenant Bypass Ltd')`);
        }),
      ).rejects.toThrow(/active session tenant and actor are required|business activation is not granted/i);

      // F. Real supported grant -> use -> revoke -> immediately denied lifecycle (NO privileged fixture bypass!)
      const pManageRes = await admin.query<{ id: string }>(
        `SELECT id FROM permissions WHERE code = 'access.manage_grants'`,
      );
      const pManageId = pManageRes.rows[0]!.id;

      // Appoint reviewerUser as tenant-root access.manage_grants via real API
      const granted = await request(app.getHttpServer())
        .post("/api/v1/organisation/access-grants")
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({
          actorUserAccountId: reviewerUser,
          permissionId: pManageId,
          scopeType: "tenant",
          scopeId: null,
        })
        .expect(201);
      const grantId = granted.body.id as string;

      // Newly granted tenant-root admin CAN create a Model B draft
      const revDraft = await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subReviewer, tenant1))
        .send({ arrangement: "model_b" })
        .expect(201);
      const revActivationId = revDraft.body.id as string;

      // Revoke that tenant-root grant via real API
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/access-grants/${grantId}`)
        .set(authHeaders(subTenantAdmin, tenant1))
        .send({ status: "revoked" })
        .expect(200);

      // Immediately DENIED creating new activation, confirming prior draft, provisioning, AND direct SQL function call
      await request(app.getHttpServer())
        .post("/api/v1/business-activations")
        .set(authHeaders(subReviewer, tenant1))
        .send({ arrangement: "model_a" })
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${revActivationId}/confirm-owner`)
        .set(authHeaders(subReviewer, tenant1))
        .expect(403);
      await request(app.getHttpServer())
        .post(`/api/v1/business-activations/${revActivationId}/provision-independent`)
        .set(authHeaders(subReviewer, tenant1))
        .send({ legalName: "Revoked Admin Attempt Ltd" })
        .expect(403);

      await expect(
        withAppActor(tenant1, reviewerUser, async (c) => {
          await c.query(`SELECT bomi.provision_independent_tenant_for_initiator('Revoked SQL Attempt Ltd')`);
        }),
      ).rejects.toThrow(/business activation is not granted/i);
    });
  });
});
