/**
 * CI-03 — Post-activation registered activity management (HTTP + disposable PostgreSQL).
 *
 * Covers:
 * - Activation lifecycle (register, idempotent register, withdraw, idempotent withdraw,
 *   409 duplicate withdrawn, reactivate, idempotent reactivate, malformed IDs, audit history).
 * - P-1 (preserve grant rows, enforce immediate operational & effective-permission ineligibility,
 *   deny cross-module operations, reject new grants & role templates, restore eligibility on
 *   reactivation without recreating/expanding grants).
 * - P-2 (explicit audited revocation of industry & module-access grants, history preserved,
 *   idempotent repeat revocation, revoked grants remain revoked after reactivation).
 * - Impact preview (before/after counts across industry, access, and module-access grants,
 *   descendant brand/branch/location scopes, exact-scope validation rejecting inherited-only
 *   descendant withdrawal with 400 module_not_active, zero mutations).
 * - Authorization & isolation (tenant admin, business-scoped admin, unauthorized user,
 *   cross-tenant user, wrong-business operating context, RLS audit visibility, inactive-owner
 *   update preservation, unique-index conflict handling).
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

// Tenant 1 hierarchy
const tenant1 = "c3000001-0000-4000-8000-000000000001";
const legal1 = "c3000001-0000-4000-8000-000000000010";
const bizA = "c3000001-0000-4000-8000-0000000000a1";
const bizB = "c3000001-0000-4000-8000-0000000000b1";
const brandA = "c3000001-0000-4000-8000-0000000000a2";
const branchA = "c3000001-0000-4000-8000-0000000000a3";
const locationA = "c3000001-0000-4000-8000-0000000000a4";

// Tenant 2 hierarchy (cross-tenant isolation)
const tenant2 = "c3000002-0000-4000-8000-000000000002";
const legal2 = "c3000002-0000-4000-8000-000000000010";
const bizT2 = "c3000002-0000-4000-8000-000000000020";

// Users
const tenantAdminUser = "c3100001-0000-4000-8000-000000000001";
const bizBAdminUser = "c3100001-0000-4000-8000-000000000002";
const subjectUser = "c3100001-0000-4000-8000-000000000003";
const unauthUser = "c3100001-0000-4000-8000-000000000004";
const inactiveOwnerUser = "c3100001-0000-4000-8000-000000000005";
const tenant2AdminUser = "c3200002-0000-4000-8000-000000000001";

const tenantAdminSub = "c3a00001-0000-4000-8000-000000000001";
const bizBAdminSub = "c3a00001-0000-4000-8000-000000000002";
const subjectSub = "c3a00001-0000-4000-8000-000000000003";
const unauthSub = "c3a00001-0000-4000-8000-000000000004";
const inactiveOwnerSub = "c3a00001-0000-4000-8000-000000000005";
const tenant2AdminSub = "c3a00002-0000-4000-8000-000000000001";

const secret = process.env.SUPABASE_JWT_SECRET ?? "ci-03-activity-management-secret";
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

describeDb("CI-03 — Post-activation registered activity management", () => {
  let app: INestApplication;
  let admin: Client;
  let appClient: Client;
  let fbActivationBizA = "";
  let hospActivationBizA = "";
  let fbGrantBizA = "";
  let fbManageGrantBizA = "";
  let fbGrantBranchA = "";
  let crossModuleGrantBizA = "";
  const oldEnv = { ...process.env };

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
      `INSERT INTO tenants (id, legal_name, status) VALUES
        ($1, 'CI-03 Tenant One', 'active'),
        ($2, 'CI-03 Tenant Two', 'active')
       ON CONFLICT (id) DO NOTHING`,
      [tenant1, tenant2],
    );

    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
        ($1, $2, 'active'),
        ($3, $4, 'active'),
        ($5, $6, 'active'),
        ($7, $8, 'active'),
        ($9, $10, 'active'),
        ($11, $12, 'active')
       ON CONFLICT (id) DO NOTHING`,
      [
        tenantAdminUser,
        tenantAdminSub,
        bizBAdminUser,
        bizBAdminSub,
        subjectUser,
        subjectSub,
        unauthUser,
        unauthSub,
        inactiveOwnerUser,
        inactiveOwnerSub,
        tenant2AdminUser,
        tenant2AdminSub,
      ],
    );

    await admin.query(
      `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status) VALUES
        (gen_random_uuid(), $1, $2, 'active'),
        (gen_random_uuid(), $1, $3, 'active'),
        (gen_random_uuid(), $1, $4, 'active'),
        (gen_random_uuid(), $1, $5, 'active'),
        (gen_random_uuid(), $1, $6, 'revoked'),
        (gen_random_uuid(), $7, $8, 'active')
       ON CONFLICT DO NOTHING`,
      [
        tenant1,
        tenantAdminUser,
        bizBAdminUser,
        subjectUser,
        unauthUser,
        inactiveOwnerUser,
        tenant2,
        tenant2AdminUser,
      ],
    );

    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
        ($1, $2, 'LE One', 'active', $3),
        ($4, $5, 'LE Two', 'active', $6)
       ON CONFLICT (id) DO NOTHING`,
      [legal1, tenant1, tenantAdminUser, legal2, tenant2, tenant2AdminUser],
    );

    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
        ($1, $2, $3, 'Business A', 'active', $4),
        ($5, $2, $3, 'Business B', 'active', $4),
        ($6, $7, $8, 'Tenant Two Biz', 'active', $9)
       ON CONFLICT (id) DO NOTHING`,
      [bizA, tenant1, legal1, tenantAdminUser, bizB, bizT2, tenant2, legal2, tenant2AdminUser],
    );

    await admin.query(
      `INSERT INTO brands (id, tenant_id, business_id, name, status, owner_user_account_id) VALUES
        ($1, $2, $3, 'Brand A', 'active', $4)
       ON CONFLICT (id) DO NOTHING`,
      [brandA, tenant1, bizA, tenantAdminUser],
    );
    await admin.query(
      `INSERT INTO branches (id, tenant_id, business_id, brand_id, name, status, owner_user_account_id) VALUES
        ($1, $2, $3, $4, 'Branch A', 'active', $5)
       ON CONFLICT (id) DO NOTHING`,
      [branchA, tenant1, bizA, brandA, tenantAdminUser],
    );
    await admin.query(
      `INSERT INTO locations (id, tenant_id, branch_id, name, status, owner_user_account_id) VALUES
        ($1, $2, $3, 'Location A', 'active', $4)
       ON CONFLICT (id) DO NOTHING`,
      [locationA, tenant1, branchA, tenantAdminUser],
    );

    const permMap = new Map<string, string>();
    const perms = await admin.query<{ id: string; code: string }>(
      `SELECT id::text, code FROM permissions WHERE code IN (
        'access.manage_grants',
        'audit.read',
        'food_and_beverage.read',
        'food_and_beverage.manage_catalogue',
        'food_and_beverage.record_waste',
        'hospitality.read',
        'construction.read'
      )`,
    );
    for (const r of perms.rows) permMap.set(r.code, r.id);

    const managePerm = permMap.get("access.manage_grants")!;
    const fbReadPerm = permMap.get("food_and_beverage.read")!;
    const fbManagePerm = permMap.get("food_and_beverage.manage_catalogue")!;

    // Tenant 1 admin: tenant + business A & B grant admin
    await admin.query(
      `INSERT INTO access_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'tenant', NULL, 'active', $2),
         ($1, $2, $3, 'business', $4, 'active', $2),
         ($1, $2, $3, 'business', $5, 'active', $2),
         ($1, $6, $3, 'business', $5, 'active', $2),
         ($7, $8, $3, 'tenant', NULL, 'active', $8),
         ($7, $8, $3, 'business', $9, 'active', $8)
       ON CONFLICT DO NOTHING`,
      [
        tenant1,
        tenantAdminUser,
        managePerm,
        bizA,
        bizB,
        bizBAdminUser,
        tenant2,
        tenant2AdminUser,
        bizT2,
      ],
    );

    // Seed active F&B and Hospitality activations on Business A.
    // Intentionally attach F&B to inactiveOwnerUser to verify 0095 reject_inactive_owner allows updates.
    const fbAct = await admin.query<{ id: string }>(
      `INSERT INTO industry_module_activations
         (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, 'food_and_beverage', 'business', $2, 'active', $3)
       RETURNING id::text`,
      [tenant1, bizA, inactiveOwnerUser],
    );
    fbActivationBizA = fbAct.rows[0]!.id;

    const hospAct = await admin.query<{ id: string }>(
      `INSERT INTO industry_module_activations
         (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, 'hospitality', 'business', $2, 'active', $3)
       RETURNING id::text`,
      [tenant1, bizA, tenantAdminUser],
    );
    hospActivationBizA = hospAct.rows[0]!.id;

    // Subject grants at Business A + descendant Branch A + cross-module grant
    const g1 = await admin.query<{ id: string }>(
      `INSERT INTO fb_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)
       RETURNING id::text`,
      [tenant1, subjectUser, fbReadPerm, bizA, tenantAdminUser],
    );
    fbGrantBizA = g1.rows[0]!.id;

    const g2 = await admin.query<{ id: string }>(
      `INSERT INTO fb_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)
       RETURNING id::text`,
      [tenant1, subjectUser, fbManagePerm, bizA, tenantAdminUser],
    );
    fbManageGrantBizA = g2.rows[0]!.id;

    const g3 = await admin.query<{ id: string }>(
      `INSERT INTO fb_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'branch', $4, 'active', $5)
       RETURNING id::text`,
      [tenant1, subjectUser, fbReadPerm, branchA, tenantAdminUser],
    );
    fbGrantBranchA = g3.rows[0]!.id;

    const cm = await admin.query<{ id: string }>(
      `INSERT INTO module_access_grants
         (tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, 'food_and_beverage', 'hospitality', 'read', 'business', $3, 'active', $4)
       RETURNING id::text`,
      [tenant1, subjectUser, bizA, tenantAdminUser],
    );
    crossModuleGrantBizA = cm.rows[0]!.id;

    await admin.query("COMMIT");
  }

  async function withAppSession<T>(
    tenantId: string,
    userId: string,
    fn: (client: Client) => Promise<T>,
  ): Promise<T> {
    await appClient.query("BEGIN");
    try {
      await appClient.query("SET LOCAL ROLE bomi_app");
      await appClient.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
      await appClient.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
      const result = await fn(appClient);
      await appClient.query("COMMIT");
      return result;
    } catch (error) {
      await appClient.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  }

  describe("Impact preview & exact-scope validation", () => {
    it("reports accurate before/after counts across industry, descendant, access, and module-access grants without mutating state", async () => {
      const res = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${bizA}&withdrawModuleCode=food_and_beverage`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);

      expect(res.body.currentActiveModules).toEqual(["food_and_beverage", "hospitality"]);
      expect(res.body.proposedActiveModules).toEqual(["hospitality"]);
      expect(res.body.withdrawModuleCode).toBe("food_and_beverage");
      // 3 active F&B grants: bizA read, bizA manage_catalogue, branchA read (descendant!)
      expect(res.body.ineligibleActiveGrants.industryModulePermissionGrants.count).toBe(3);
      // Shared access.manage_grants remain eligible
      expect(res.body.ineligibleActiveGrants.accessPermissionGrants.count).toBe(0);
      // Cross-module grant food_and_beverage -> hospitality becomes ineligible
      expect(res.body.ineligibleActiveGrants.moduleAccessGrants.count).toBe(1);

      // Verify zero DB mutations
      const row = await admin.query<{ status: string }>(
        `SELECT status FROM industry_module_activations WHERE id = $1::uuid`,
        [fbActivationBizA],
      );
      expect(row.rows[0]?.status).toBe("active");
    });

    it("rejects descendant scope withdrawal preview when activity is only inherited from business (400 module_not_active)", async () => {
      for (const [scopeType, scopeId] of [
        ["brand", brandA],
        ["branch", branchA],
        ["location", locationA],
      ] as const) {
        const res = await request(app.getHttpServer())
          .get(
            `/api/v1/organisation/module-activations/impact-preview?scopeType=${scopeType}&scopeId=${scopeId}&withdrawModuleCode=food_and_beverage`,
          )
          .set(authHeaders(tenantAdminSub, tenant1, bizA))
          .expect(400);
        expect(res.body.code).toBe("module_not_active");
      }
    });

    it("rejects legal-entity scope preview when no legal-entity activation row exists, and supports exact branch activation preview", async () => {
      const leRes = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=legal_entity&scopeId=${legal1}&withdrawModuleCode=food_and_beverage`,
        )
        .set(authHeaders(tenantAdminSub, tenant1))
        .expect(400);
      expect(leRes.body.code).toBe("module_not_active");

      // Register a direct construction activation on branchA and verify exact branch preview
      const branchReg = await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ moduleCode: "construction", scopeType: "branch", scopeId: branchA })
        .expect(201);
      const branchActId = branchReg.body.id as string;

      const branchPreview = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=branch&scopeId=${branchA}&withdrawModuleCode=construction`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);
      expect(branchPreview.body.currentActiveModules).toContain("construction");
      expect(branchPreview.body.proposedActiveModules).not.toContain("construction");

      // Clean up branch activation by withdrawing
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${branchActId}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "withdrawn" })
        .expect(200);
    });
  });

  describe("Activation lifecycle, P-1 enforcement, and P-2 explicit revocation", () => {
    it("allows subject F&B operation and cross-module helper while activity is active", async () => {
      const prod = await request(app.getHttpServer())
        .post("/api/v1/food-and-beverage/products")
        .set(authHeaders(subjectSub, tenant1, bizA))
        .send({ name: "CI-03 Pre-Withdraw Product", scopeType: "business", scopeId: bizA })
        .expect(201);
      expect(prod.body.id).toBeTruthy();

      const eff = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/directory/effective-permissions?actorUserAccountId=${subjectUser}&scopeType=business&scopeId=${bizA}`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);
      const codes = (eff.body as Array<{ code: string }>).map((r) => r.code);
      expect(codes).toContain("food_and_beverage.read");
      expect(codes).toContain("food_and_beverage.manage_catalogue");

      const crossAllowed = await withAppSession(tenant1, subjectUser, async (c) => {
        const q = await c.query<{ ok: boolean }>(
          `SELECT bomi.current_actor_may_cross_module('food_and_beverage', 'hospitality', 'read', 'business', $1::uuid) AS ok`,
          [bizA],
        );
        return q.rows[0]?.ok;
      });
      expect(crossAllowed).toBe(true);
    });

    it("withdraws active activity (even with inactive original owner), preserves grants, denies operational use & new grants/templates, and records audit transition", async () => {
      const withdrawRes = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "withdrawn" })
        .expect(200);

      expect(withdrawRes.body.id).toBe(fbActivationBizA);
      expect(withdrawRes.body.status).toBe("withdrawn");
      expect(withdrawRes.body.previousStatus).toBe("active");
      expect(withdrawRes.body.alreadyApplied).toBe(false);
      expect(withdrawRes.body.actorUserAccountId).toBe(tenantAdminUser);
      expect(withdrawRes.body.changedAt).toBeTruthy();

      // Idempotent repeat withdraw
      const repeat = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "withdrawn" })
        .expect(200);
      expect(repeat.body.alreadyApplied).toBe(true);
      expect(repeat.body.previousStatus).toBeNull();

      // Duplicate POST on existing withdrawn module must 409
      const dup = await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ moduleCode: "food_and_beverage", scopeType: "business", scopeId: bizA })
        .expect(409);
      expect(dup.body.code).toBe("module_activation_withdrawn_exists");

      // P-1: existing grant rows MUST remain intact and active in DB
      const grants = await admin.query<{ id: string; status: string }>(
        `SELECT id::text, status FROM fb_permission_grants WHERE id = ANY($1::uuid[])`,
        [[fbGrantBizA, fbManageGrantBizA, fbGrantBranchA]],
      );
      expect(grants.rows).toHaveLength(3);
      for (const row of grants.rows) {
        expect(row.status).toBe("active");
      }

      // P-1: operational F&B API call is immediately denied (403)
      await request(app.getHttpServer())
        .post("/api/v1/food-and-beverage/products")
        .set(authHeaders(subjectSub, tenant1, bizA))
        .send({ name: "CI-03 Denied Product", scopeType: "business", scopeId: bizA })
        .expect(403);

      // P-1: DB helpers immediately deny F&B permission and cross-module access
      const dbChecks = await withAppSession(tenant1, subjectUser, async (c) => {
        const fb = await c.query<{ ok: boolean }>(
          `SELECT bomi.current_actor_holds_fb_permission('food_and_beverage.read', 'business', $1::uuid) AS ok`,
          [bizA],
        );
        const fbBranch = await c.query<{ ok: boolean }>(
          `SELECT bomi.current_actor_holds_fb_permission('food_and_beverage.read', 'branch', $1::uuid) AS ok`,
          [branchA],
        );
        const cross = await c.query<{ ok: boolean }>(
          `SELECT bomi.current_actor_may_cross_module('food_and_beverage', 'hospitality', 'read', 'business', $1::uuid) AS ok`,
          [bizA],
        );
        return { fb: fb.rows[0]?.ok, fbBranch: fbBranch.rows[0]?.ok, cross: cross.rows[0]?.ok };
      });
      expect(dbChecks).toEqual({ fb: false, fbBranch: false, cross: false });

      // P-1: effective-permissions omits withdrawn-activity grants (consistent with operational auth)
      const effDir = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/directory/effective-permissions?actorUserAccountId=${subjectUser}&scopeType=business&scopeId=${bizA}`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);
      expect((effDir.body as Array<{ code: string }>).map((r) => r.code)).not.toContain(
        "food_and_beverage.read",
      );

      // Operating-context check: subject's only grants on bizA are now ineligible -> 403 for bizA context
      await request(app.getHttpServer())
        .get("/api/v1/operational/effective-permissions")
        .set(authHeaders(subjectSub, tenant1, bizA))
        .expect(403);

      // Without operating-business header, operational effective-permissions returns 200 without F&B codes
      const effOp = await request(app.getHttpServer())
        .get("/api/v1/operational/effective-permissions")
        .set(authHeaders(subjectSub, tenant1))
        .expect(200);
      expect((effOp.body as Array<{ code: string }>).map((r) => r.code)).not.toContain(
        "food_and_beverage.read",
      );
      expect((effOp.body as Array<{ code: string }>).map((r) => r.code)).not.toContain(
        "food_and_beverage.manage_catalogue",
      );

      // P-1: new grants & role templates requiring withdrawn module are rejected (400 permission_not_eligible)
      const newGrant = await request(app.getHttpServer())
        .post("/api/v1/organisation/permission-grants")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({
          actorUserAccountId: subjectUser,
          permissionCodes: ["food_and_beverage.record_waste"],
          scopeType: "business",
          scopeId: bizA,
        })
        .expect(400);
      expect(newGrant.body.code).toBe("permission_not_eligible");

      const tplRes = await request(app.getHttpServer())
        .post("/api/v1/organisation/role-templates/business_fb_kitchen_operator/apply")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({
          actorUserAccountId: unauthUser,
          scopeType: "business",
          scopeId: bizA,
        })
        .expect(400);
      expect(tplRes.body.code).toBe("permission_not_eligible");

      // Audit history records previous_status = 'active' -> status = 'withdrawn'
      const hist = await request(app.getHttpServer())
        .get("/api/v1/organisation/module-activations/history")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);
      const entry = (
        hist.body as Array<{
          object_id: string;
          action: string;
          actor_user_account_id: string;
          payload: { status?: string; previous_status?: string };
        }>
      ).find(
        (e) =>
          e.object_id === fbActivationBizA &&
          e.action === "update" &&
          e.payload?.status === "withdrawn",
      );
      expect(entry).toBeDefined();
      expect(entry?.payload.previous_status).toBe("active");
      expect(entry?.actor_user_account_id).toBe(tenantAdminUser);
    });

    it("P-2: supports explicit audited revocation of affected industry & cross-module grants idempotently while preserving history", async () => {
      // Revoke fbGrantBizA (leave fbManageGrantBizA preserved active for reactivation check)
      const rev1 = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-permission-grants/${fbGrantBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "revoked" })
        .expect(200);
      expect(rev1.body.status).toBe("revoked");
      expect(rev1.body.alreadyRevoked).toBe(false);

      // Idempotent repeat revoke
      const rev2 = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-permission-grants/${fbGrantBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "revoked" })
        .expect(200);
      expect(rev2.body.alreadyRevoked).toBe(true);

      // Grant remains in DB with status='revoked'
      const row = await admin.query<{ status: string }>(
        `SELECT status FROM fb_permission_grants WHERE id = $1::uuid`,
        [fbGrantBizA],
      );
      expect(row.rows[0]?.status).toBe("revoked");

      // Explicit revoke of cross-module grant is also idempotent
      const cmRev1 = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-access-grants/${crossModuleGrantBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "revoked" })
        .expect(200);
      expect(cmRev1.body.alreadyRevoked).toBe(false);

      const cmRev2 = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-access-grants/${crossModuleGrantBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "revoked" })
        .expect(200);
      expect(cmRev2.body.alreadyRevoked).toBe(true);
    });

    it("reactivates withdrawn activity, restores eligibility for preserved grants without recreating revoked grants, and is idempotent", async () => {
      const countBefore = await admin.query<{ c: string }>(
        `SELECT count(*)::text AS c FROM fb_permission_grants WHERE tenant_id = $1::uuid`,
        [tenant1],
      );

      const reactivate = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "active" })
        .expect(200);
      expect(reactivate.body.status).toBe("active");
      expect(reactivate.body.previousStatus).toBe("withdrawn");
      expect(reactivate.body.alreadyApplied).toBe(false);

      // Idempotent repeat reactivation
      const repeatReact = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "active" })
        .expect(200);
      expect(repeatReact.body.alreadyApplied).toBe(true);

      // Idempotent POST on active module returns alreadyApplied: true without inserting duplicate
      const postActive = await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ moduleCode: "food_and_beverage", scopeType: "business", scopeId: bizA })
        .expect(201);
      expect(postActive.body.id).toBe(fbActivationBizA);
      expect(postActive.body.alreadyApplied).toBe(true);

      // Grant row count unchanged; revoked grant remains revoked; preserved grant works again
      const countAfter = await admin.query<{ c: string }>(
        `SELECT count(*)::text AS c FROM fb_permission_grants WHERE tenant_id = $1::uuid`,
        [tenant1],
      );
      expect(countAfter.rows[0]?.c).toBe(countBefore.rows[0]?.c);

      const revokedRow = await admin.query<{ status: string }>(
        `SELECT status FROM fb_permission_grants WHERE id = $1::uuid`,
        [fbGrantBizA],
      );
      expect(revokedRow.rows[0]?.status).toBe("revoked");

      const eff = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/directory/effective-permissions?actorUserAccountId=${subjectUser}&scopeType=business&scopeId=${bizA}`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .expect(200);
      const codes = (eff.body as Array<{ code: string }>).map((r) => r.code);
      expect(codes).toContain("food_and_beverage.manage_catalogue");
      expect(codes).not.toContain("food_and_beverage.read");

      // Preserved operational grant works again
      await request(app.getHttpServer())
        .post("/api/v1/food-and-beverage/products")
        .set(authHeaders(subjectSub, tenant1, bizA))
        .send({ name: "CI-03 Post-Reactivate Product", scopeType: "business", scopeId: bizA })
        .expect(201);
    });

    it("rejects malformed activation IDs with 400 and handles unique-index conflicts with 409", async () => {
      await request(app.getHttpServer())
        .patch("/api/v1/organisation/module-activations/not-a-uuid")
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "withdrawn" })
        .expect(400);

      // Insert a second historical withdrawn row for hospitality on bizA while hospActivationBizA is active
      const extra = await admin.query<{ id: string }>(
        `INSERT INTO industry_module_activations
           (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, 'hospitality', 'business', $2, 'withdrawn', $3)
         RETURNING id::text`,
        [tenant1, bizA, tenantAdminUser],
      );
      const conflictId = extra.rows[0]!.id;

      // Attempting to reactivate the second row collides with the partial unique index -> 409
      const conflictRes = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${conflictId}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizA))
        .send({ status: "active" })
        .expect(409);
      expect(conflictRes.body.code).toBe("module_activation_conflict");

      expect(hospActivationBizA).toBeTruthy();
    });
  });

  describe("Authorization, operating-context isolation, cross-tenant denial, and RLS", () => {
    it("allows business-scoped administrator to manage Business B activities & grants, while denying tenant scope and Business A", async () => {
      // Business B admin can register, preview, withdraw, reactivate on Business B
      const regB = await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .send({ moduleCode: "construction", scopeType: "business", scopeId: bizB })
        .expect(201);
      const actB = regB.body.id as string;

      await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${bizB}&withdrawModuleCode=construction`,
        )
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${actB}`)
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .send({ status: "withdrawn" })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${actB}`)
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .send({ status: "active" })
        .expect(200);

      // Business B admin CAN read permissions catalogue, role templates, and own activity history
      await request(app.getHttpServer())
        .get("/api/v1/organisation/permissions")
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .expect(200);
      await request(app.getHttpServer())
        .get("/api/v1/organisation/role-templates")
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .expect(200);

      const histB = await request(app.getHttpServer())
        .get("/api/v1/organisation/module-activations/history")
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .expect(200);
      const histIds = (histB.body as Array<{ object_id: string }>).map((e) => e.object_id);
      expect(histIds).toContain(actB);
      expect(histIds).not.toContain(fbActivationBizA);

      // Business B admin CANNOT apply tenant-scoped role template or create tenant-scoped grant
      await request(app.getHttpServer())
        .post("/api/v1/organisation/role-templates/tenant_bootstrap_admin/apply")
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .send({
          actorUserAccountId: unauthUser,
          scopeType: "tenant",
          scopeId: null,
          anchorBusinessScopeId: bizB,
        })
        .expect(403);

      // Business B admin CANNOT touch Business A activations or preview
      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .send({ status: "withdrawn" })
        .expect(403);

      await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${bizA}&withdrawModuleCode=food_and_beverage`,
        )
        .set(authHeaders(bizBAdminSub, tenant1, bizB))
        .expect(403);

      // Direct RLS check on audit_events: bizBAdmin sees only Business B activity events (0 Business A)
      const rlsCounts = await withAppSession(tenant1, bizBAdminUser, async (c) => {
        const res = await c.query<{ object_id: string; object_type: string }>(
          `SELECT object_id::text, object_type FROM audit_events WHERE tenant_id = $1::uuid`,
          [tenant1],
        );
        return res.rows;
      });
      expect(rlsCounts.some((r) => r.object_id === actB)).toBe(true);
      expect(rlsCounts.some((r) => r.object_id === fbActivationBizA)).toBe(false);
      expect(rlsCounts.every((r) => r.object_type === "industry_module_activations")).toBe(true);
    });

    it("denies unauthorized users across register, withdraw, preview, and history (403)", async () => {
      await request(app.getHttpServer())
        .post("/api/v1/organisation/module-activations")
        .set(authHeaders(unauthSub, tenant1, bizA))
        .send({ moduleCode: "construction", scopeType: "business", scopeId: bizA })
        .expect(403);

      await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(unauthSub, tenant1, bizA))
        .send({ status: "withdrawn" })
        .expect(403);

      await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${bizA}&withdrawModuleCode=food_and_beverage`,
        )
        .set(authHeaders(unauthSub, tenant1, bizA))
        .expect(403);

      await request(app.getHttpServer())
        .get("/api/v1/organisation/module-activations/history")
        .set(authHeaders(unauthSub, tenant1, bizA))
        .expect(403);
    });

    it("enforces cross-tenant non-disclosure (404/isolated history) and wrong-business operating-context mismatch (403)", async () => {
      // Cross-tenant admin attempting to withdraw Tenant 1 activation -> 404 non-disclosing
      const crossPatch = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenant2AdminSub, tenant2, bizT2))
        .send({ status: "withdrawn" })
        .expect(404);
      expect(crossPatch.body.code).toBe("module_activation_not_found");

      // Cross-tenant admin history sees zero Tenant 1 events
      const crossHist = await request(app.getHttpServer())
        .get("/api/v1/organisation/module-activations/history")
        .set(authHeaders(tenant2AdminSub, tenant2, bizT2))
        .expect(200);
      expect(crossHist.body).toEqual([]);

      // Wrong-business operating context: Tenant 1 admin operating as Business B cannot withdraw Business A
      const wrongBiz = await request(app.getHttpServer())
        .patch(`/api/v1/organisation/module-activations/${fbActivationBizA}`)
        .set(authHeaders(tenantAdminSub, tenant1, bizB))
        .send({ status: "withdrawn" })
        .expect(403);
      expect(wrongBiz.body.code).toBe("operating_context_scope_mismatch");

      const wrongBizPreview = await request(app.getHttpServer())
        .get(
          `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${bizA}&withdrawModuleCode=food_and_beverage`,
        )
        .set(authHeaders(tenantAdminSub, tenant1, bizB))
        .expect(403);
      expect(wrongBizPreview.body.code).toBe("operating_context_scope_mismatch");
    });
  });
});
