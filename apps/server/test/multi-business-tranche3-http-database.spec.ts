/**
 * Multi-business Tranche 3 — Model A E2E, Forms/Workforce operating filters, worker GUC (disposable DB).
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";
import {
  runJobWithWorkerOperatingContext,
  WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID,
  WORKER_PAYLOAD_OPERATING_BUSINESS_ID,
} from "../src/infrastructure/workers/worker-operating-context";
import type { JobEnvelope } from "../src/infrastructure/queue/job-queue.port";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenant = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c101";
const businessA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a1";
const businessB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b2";
const user = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c001";
const bootstrapUser = "c5c5c5c5-c5c5-4c5c-8c5c-c5c5c5c5c501";
const reviewerUser = "c6c6c6c6-c6c6-4c6c-8c6c-c6c6c6c6c601";
const subject = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";
const reviewerSubject = "f6f6f6f6-f6f6-4f6f-8f6f-f6f6f6f6f601";
const itemA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a2";
const itemB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b5";
const formA = "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1a1";
const formB = "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2b2";
const wfMemberA = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const wfMemberB = "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2";
const wp08OpeningA = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1f1";
const wp08AppA = "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2f2";
const wp08DeptA = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1f1";
const wp08DeptB = "d2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d2f2";
const wp09TaskA = "a9a9a9a9-a9a9-4a9a-8a9a-a9a9a9a9a9a1";
const wp09TaskB = "b9b9b9b9-b9b9-4b9b-8b9b-b9b9b9b9b9b2";
const wp09BizOnlyUser = "c7c7c7c7-c7c7-4c7c-8c7c-c7c7c7c7c701";
const wp09BizOnlySubject = "e7e7e7e7-e7e7-4e7e-8e7e-e7e7e7e7e701";
const wp09BizOnlyMember = "d7d7d7d7-d7d7-4d7d-8d7d-d7d7d7d7d701";
const wp11SfA = "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1c101";
const wp11SfB = "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2c102";
const wp11CustA = "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c103";
const wp11CustB = "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c104";
const wp11OrderA = "d5d5d5d5-d5d5-4d5d-8d5d-d5d5d5d5d505";
const wp11OrderB = "d6d6d6d6-d6d6-4d6d-8d6d-d6d6d6d6d606";
const guestTokenHash = "a".repeat(64);
const secret = process.env.SUPABASE_JWT_SECRET ?? "multi-business-tranche3-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const auth = () => `Bearer ${token(subject)}`;
const reviewerAuth = () => `Bearer ${token(reviewerSubject)}`;

describeDb("Multi-business Tranche 3 (integrated disposable)", () => {
  let app: INestApplication;
  let admin: Client;
  let appClient: Client;
  const oldEnv = { ...process.env };

  jest.setTimeout(120_000);

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    appClient = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await admin.connect();
    await appClient.connect();
    await seed();
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    await appClient?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    const legal = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1aa";
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Group Co', 'active') ON CONFLICT DO NOTHING`,
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active'), ($3, $4, 'active'), ($5, $6, 'active'), ($7, $8, 'active') ON CONFLICT DO NOTHING`,
      [
        user,
        subject,
        bootstrapUser,
        "e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e501",
        reviewerUser,
        reviewerSubject,
        wp09BizOnlyUser,
        wp09BizOnlySubject,
      ],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active'), ($1, $4, 'active'), ($1, $5, 'active') ON CONFLICT DO NOTHING`,
      [tenant, user, bootstrapUser, reviewerUser, wp09BizOnlyUser],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'Group LE', 'active', $3) ON CONFLICT DO NOTHING`,
      [legal, tenant, user],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $4, 'Business A', 'active', $3), ($5, $2, $4, 'Business B', 'active', $3) ON CONFLICT DO NOTHING`,
      [businessA, tenant, user, legal, businessB],
    );
    await admin.query(
      `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Item A', 'business', $3, $4), ($5, $2, 'Item B', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [itemA, tenant, businessA, user, itemB, businessB],
    );
    async function grantAccessTenant(code: string) {
      const perm = await admin.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      const permId = perm.rows[0]?.id;
      if (!permId) return;
      await admin.query(
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning'
         WHERE NOT EXISTS (
           SELECT 1 FROM access_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
        [tenant, user, permId],
      );
    }
    async function grantWorkflowTenant(code: string) {
      const perm = await admin.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      const permId = perm.rows[0]?.id;
      if (!permId) return;
      await admin.query(
        `INSERT INTO workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2
         WHERE NOT EXISTS (
           SELECT 1 FROM workflow_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
        [tenant, user, permId],
      );
    }
    async function grantModuleTenant(table: string, code: string) {
      const perm = await admin.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      const permId = perm.rows[0]?.id;
      if (!permId) return;
      for (const businessId of [businessA, businessB]) {
        await admin.query(
          `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $2) ON CONFLICT DO NOTHING`,
          [tenant, user, permId, businessId],
        );
      }
    }
    await grantAccessTenant("shared.initiate_business_activation");
    await grantAccessTenant("access.manage_grants");
    const auditRead = await admin.query(`SELECT id FROM permissions WHERE code = 'audit.read'`);
    if (auditRead.rows[0]?.id) {
      await admin.query(
        `INSERT INTO evidence_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2
         WHERE NOT EXISTS (
           SELECT 1 FROM evidence_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
        [tenant, user, auditRead.rows[0].id],
      );
    }
    await grantWorkflowTenant("workflow.submit");
    await grantWorkflowTenant("workflow.read");
    await grantModuleTenant("workflow_permission_grants", "workflow.read");
    const wfApprove = await admin.query(`SELECT id FROM permissions WHERE code = 'workflow.approve'`);
    const wfApproveId = wfApprove.rows[0]?.id;
    if (wfApproveId) {
      await admin.query(
        `INSERT INTO workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2) ON CONFLICT DO NOTHING`,
        [tenant, reviewerUser, wfApproveId],
      );
    }
    const manageGrants = await admin.query(`SELECT id FROM permissions WHERE code = 'access.manage_grants'`);
    const manageGrantsId = manageGrants.rows[0]?.id;
    if (manageGrantsId) {
      await admin.query(
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning'
         WHERE NOT EXISTS (
           SELECT 1 FROM access_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
        [tenant, reviewerUser, manageGrantsId],
      );
    }
    await grantModuleTenant("forms_permission_grants", "forms.read");
    await grantModuleTenant("workforce_permission_grants", "workforce.read");
    const wfManage = await admin.query(`SELECT id FROM permissions WHERE code = 'workforce.manage_employment'`);
    const wfManageId = wfManage.rows[0]?.id;
    if (wfManageId) {
      await admin.query(
        `INSERT INTO workforce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2) ON CONFLICT DO NOTHING`,
        [tenant, user, wfManageId, businessB],
      );
    }
    const invPerm = await admin.query(`SELECT id FROM permissions WHERE code = 'inventory.read'`);
    const invId = invPerm.rows[0]?.id;
    if (invId) {
      await admin.query(
        `INSERT INTO inventory_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2), ($1, $2, $3, 'business', $5, 'active', $2) ON CONFLICT DO NOTHING`,
        [tenant, user, invId, businessA, businessB],
      );
    }
    const tpl = await admin.query<{ id: string; version: number }>(
      `SELECT id, version FROM form_templates WHERE code = 'daily_expense' AND status = 'active' LIMIT 1`,
    );
    const templateId = tpl.rows[0]?.id;
    const templateVersion = tpl.rows[0]?.version ?? 1;
    if (templateId) {
      await admin.query(
        `INSERT INTO form_instances (
           id, tenant_id, template_id, template_code, template_version, scope_type, scope_id, status, revision,
           data, channel, created_by
         ) VALUES
           ($1, $2, $7, 'daily_expense', $8, 'business', $3, 'draft', 1, '{}', 'internal', $4),
           ($5, $2, $7, 'daily_expense', $8, 'business', $6, 'draft', 1, '{}', 'internal', $4)
         ON CONFLICT DO NOTHING`,
        [formA, tenant, businessA, user, formB, businessB, templateId, templateVersion],
      );
    }
    await admin.query(
      `INSERT INTO workforce_members (
         id, tenant_id, legal_name, status, scope_type, scope_id, owner_user_account_id
       ) VALUES
         ($1, $2, 'Member A', 'active', 'business', $3, $4),
         ($5, $2, 'Member B', 'active', 'business', $6, $4)
       ON CONFLICT DO NOTHING`,
      [wfMemberA, tenant, businessA, user, wfMemberB, businessB],
    );
    await admin.query(
      `INSERT INTO departments (id, tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Dept A', 'active', 'business', $3, $4), ($5, $2, 'Dept B', 'active', 'business', $6, $4)
       ON CONFLICT DO NOTHING`,
      [wp08DeptA, tenant, businessA, user, wp08DeptB, businessB],
    );
    const recRead = await admin.query(`SELECT id FROM permissions WHERE code = 'recruitment.read'`);
    const recReadId = recRead.rows[0]?.id;
    if (recReadId) {
      for (const businessId of [businessA, businessB]) {
        await admin.query(
          `INSERT INTO recruitment_permission_grants (
             tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
           ) VALUES ($1, $2, $3, 'business', $4, 'active', $2) ON CONFLICT DO NOTHING`,
          [tenant, user, recReadId, businessId],
        );
      }
    }
    await admin.query(
      `INSERT INTO recruitment_openings (
         id, tenant_id, business_id, slug, title, department_label, summary, status, scope_type, scope_id, created_by
       ) VALUES ($1, $2, $3, 'wp08-barista', 'Barista', 'Kitchen', 'Role summary text here', 'published', 'business', $3, $4)
       ON CONFLICT DO NOTHING`,
      [wp08OpeningA, tenant, businessA, user],
    );
    await admin.query(
      `INSERT INTO workflow_tasks (
         id, tenant_id, title, status, submitted_by, scope_type, scope_id, owner_user_account_id
       ) VALUES
         ($1, $2, 'Task A', 'submitted', $4, 'business', $3, $4),
         ($5, $2, 'Task B', 'submitted', $4, 'business', $6, $4)
       ON CONFLICT DO NOTHING`,
      [wp09TaskA, tenant, businessA, user, wp09TaskB, businessB],
    );
    await admin.query(
      `INSERT INTO workforce_members (
         id, tenant_id, legal_name, status, scope_type, scope_id, owner_user_account_id, user_account_id
       ) VALUES ($1, $2, 'Biz B only', 'active', 'business', $3, $4, $5)
       ON CONFLICT DO NOTHING`,
      [wp09BizOnlyMember, tenant, businessB, user, wp09BizOnlyUser],
    );
    await admin.query(
      `INSERT INTO recruitment_applications (
         id, tenant_id, business_id, opening_id, public_reference, stage, full_name, email, email_normalized,
         phone, location, experience, availability, message, consent_recorded, privacy_notice_version,
         consent_recorded_at, fingerprint, scope_type, scope_id
       ) VALUES (
         $1, $2, $3, $4, 'APP-0123456789AB', 'new', 'Seed Applicant', 'seed@example.com', 'seed@example.com',
         '+1', 'City', '1y', 'Now', 'Hello', true, 'v1', now(), 'a8a8a8a8-fingerprint-wp08-seed-a8a8', 'business', $3
       ) ON CONFLICT DO NOTHING`,
      [wp08AppA, tenant, businessA, wp08OpeningA],
    );
    async function grantCommerceTenant(code: string) {
      const perm = await admin.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
      const permId = perm.rows[0]?.id;
      if (!permId) return;
      await admin.query(
        `INSERT INTO commerce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2
         WHERE NOT EXISTS (
           SELECT 1 FROM commerce_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.status = 'active'
         )`,
        [tenant, user, permId],
      );
    }
    await grantCommerceTenant("commerce.order.read");
    await grantCommerceTenant("commerce.storefront.write");
    await grantCommerceTenant("commerce.catalogue.read");
    await admin.query(
      `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, 'food_and_beverage', 'business', $2, 'active', $3),
              ($1, 'construction', 'business', $4, 'active', $3)
       ON CONFLICT DO NOTHING`,
      [tenant, businessA, user, businessB],
    );
    await admin.query(
      `INSERT INTO commerce_storefronts (
         id, tenant_id, business_id, name, slug, status, publication_state,
         default_currency, time_zone, public_config, created_by
       ) VALUES
         ($1, $2, $3, 'WP11 Shop A', 'wp11-shop-a', 'active', 'unpublished', 'NGN', 'Africa/Lagos', '{}'::jsonb, $4),
         ($5, $2, $6, 'WP11 Shop B', 'wp11-shop-b', 'active', 'unpublished', 'NGN', 'Africa/Lagos', '{}'::jsonb, $4)
       ON CONFLICT DO NOTHING`,
      [wp11SfA, tenant, businessA, user, wp11SfB, businessB],
    );
    await admin.query(`
      ALTER TABLE commerce_orders
        ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'not_required';
      ALTER TABLE commerce_orders
        ADD COLUMN IF NOT EXISTS assigned_user_account_id uuid REFERENCES user_accounts (id);
    `);
    await admin.query(
      `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, phone, status)
       VALUES ($1, $2, $3, 'WP11 Customer A', '+234801', 'guest'),
              ($4, $2, $5, 'WP11 Customer B', '+234802', 'guest')
       ON CONFLICT DO NOTHING`,
      [wp11CustA, tenant, businessA, wp11CustB, businessB],
    );
    await admin.query(
      `INSERT INTO commerce_orders (
         id, tenant_id, storefront_id, business_id, customer_id, public_reference, status,
         payment_status, payment_method, currency_code, subtotal_minor, delivery_fee_minor,
         discount_minor, tax_minor, total_minor, fulfilment_method, contact_name, contact_phone,
         guest_access_token_hash, guest_access_token_expires_at, request_fingerprint, placed_at
       ) VALUES
         ($1, $2, $3, $4, $5, 'ORD-A1A1A1A1A1', 'pending', 'not_required', 'not_required', 'NGN',
          1000, 0, 0, 0, 1000, 'collection', 'WP11 Order A', '+234801000001', $6,
          now() + interval '7 days', 'fp-a', now()),
         ($7, $2, $8, $9, $10, 'ORD-B2B2B2B2B2', 'pending', 'not_required', 'not_required', 'NGN',
          2000, 0, 0, 0, 2000, 'collection', 'WP11 Order B', '+234802000002', $6,
          now() + interval '7 days', 'fp-b', now())
       ON CONFLICT DO NOTHING`,
      [
        wp11OrderA,
        tenant,
        wp11SfA,
        businessA,
        wp11CustA,
        guestTokenHash,
        wp11OrderB,
        wp11SfB,
        businessB,
        wp11CustB,
      ],
    );
    await admin.query("SET session_replication_role = origin");
    const managePerm = await admin.query(`SELECT id FROM permissions WHERE code = 'access.manage_grants'`);
    const managePermId = managePerm.rows[0]?.id;
    if (managePermId) {
      await admin.query("SET session_replication_role = replica");
      for (const actorId of [user, reviewerUser]) {
        await admin.query(
          `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
           VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning')
           ON CONFLICT DO NOTHING`,
          [tenant, actorId, managePermId],
        );
      }
      await admin.query("SET session_replication_role = origin");
    }
    await admin.query("COMMIT");
  }

  it("Gate A — Model A activation links onboarding activate → active request + operating context", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ arrangement: "model_a" })
      .expect(201);
    const activationId = String(created.body.id);
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    const draft = {
      business: { legalName: "Model A Bakery Ltd", operatingName: "Model A Bakery" },
      proposedLocation: { name: "Court Area" },
      activation: {
        bootstrapAdminUserAccountId: bootstrapUser,
        industryModules: ["food_and_beverage"],
      },
    };
    const onboarding = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ scopeType: "tenant", draftContent: draft })
      .expect(201);
    const sessionId = String(onboarding.body.id);
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/link-onboarding`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ onboardingSessionId: sessionId })
      .expect(200);
    const rev = Number(onboarding.body.revision);
    const submitted = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ expectedRevision: rev })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/approve`)
      .set("authorization", reviewerAuth())
      .set("x-tenant-id", tenant)
      .send({ revisionId: submitted.body.revisionId })
      .expect(201);
    const sessionAfter = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set("authorization", reviewerAuth())
      .set("x-tenant-id", tenant)
      .expect(200);
    const activated = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ expectedRevision: Number(sessionAfter.body.revision) })
      .expect(200);
    const newBusinessId = String(activated.body.businessId);
    const activationRow = await admin.query<{ status: string }>(
      `SELECT status FROM business_activation_requests WHERE id = $1`,
      [activationId],
    );
    expect(activationRow.rows[0]?.status).toBe("active");
    const contexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    const ctx = contexts.body as Array<{ businessId: string }>;
    expect(ctx.some((r) => r.businessId === newBusinessId)).toBe(true);
    const stock = await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/item-insights")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", newBusinessId)
      .expect(200);
    expect((stock.body as unknown[]).every((r) => (r as { item_id?: string }).item_id !== itemA)).toBe(
      true,
    );
    const audit = await admin.query<{ action: string; actor_user_account_id: string }>(
      `SELECT action, actor_user_account_id::text
         FROM audit_events
        WHERE object_id = $1::uuid AND action = 'business_activation_owner_confirmed'`,
      [activationId],
    );
    expect(audit.rows[0]?.actor_user_account_id).toBe(user);
  });

  it("Gate A (deny) — activate without initiate or manage_grants is forbidden", async () => {
    const deniedUser = "c7c7c7c7-c7c7-4c7c-8c7c-c7c7c7c7c701";
    const deniedSubject = "e7e7e7e7-e7e7-4e7e-8e7e-e7e7e7e7e701";
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
      [deniedUser, deniedSubject],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
      [tenant, deniedUser],
    );
    const draft = {
      business: { legalName: "Denied Co", operatingName: "Denied" },
      proposedLocation: { name: "X" },
      activation: { bootstrapAdminUserAccountId: bootstrapUser },
    };
    const onboarding = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ scopeType: "tenant", draftContent: draft })
      .expect(201);
    const sessionId = String(onboarding.body.id);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ expectedRevision: Number(onboarding.body.revision) })
      .expect(201);
    const sessionAfter = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set("authorization", reviewerAuth())
      .set("x-tenant-id", tenant)
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set("authorization", `Bearer ${token(deniedSubject)}`)
      .set("x-tenant-id", tenant)
      .send({ expectedRevision: Number(sessionAfter.body.revision) })
      .expect(403);
  });

  it("Gate C — Forms list respects operating business context", async () => {
    const asA = await request(app.getHttpServer())
      .get("/api/v1/forms")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const idsA = (asA.body as Array<{ id: string }>).map((r) => r.id);
    expect(idsA).toContain(formA);
    expect(idsA).not.toContain(formB);
  });

  it("Gate D — Workforce members list respects operating business context", async () => {
    const asB = await request(app.getHttpServer())
      .get("/api/v1/workforce/members")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    const ids = (asB.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(wfMemberB);
    expect(ids).not.toContain(wfMemberA);
  });

  it("Gate B — Worker job restores and clears operating GUC without inheriting next job", async () => {
    const jobA: JobEnvelope = {
      id: "11111111-1111-4111-8111-111111111111",
      tenantId: tenant,
      kind: "probe",
      attempt: 1,
      enqueuedAt: new Date().toISOString(),
      payload: {
        [WORKER_PAYLOAD_OPERATING_BUSINESS_ID]: businessA,
        [WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID]: user,
      },
    };
    const jobB: JobEnvelope = {
      id: "22222222-2222-4222-8222-222222222222",
      tenantId: tenant,
      kind: "probe",
      attempt: 1,
      enqueuedAt: new Date().toISOString(),
      payload: {
        [WORKER_PAYLOAD_OPERATING_BUSINESS_ID]: businessB,
        [WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID]: user,
      },
    };
    let capturedA = "";
    let capturedB = "";
    await admin.query("BEGIN");
    await admin.query(`SET LOCAL ROLE bomi_app`);
    try {
      await runJobWithWorkerOperatingContext(admin, jobA, async () => {
        const g = await admin.query<{ v: string }>(
          `SELECT NULLIF(current_setting('bomi.operating_business_id', true), '') AS v`,
        );
        capturedA = g.rows[0]?.v ?? "";
        const items = await admin.query<{ id: string }>(
          `SELECT id FROM inventory_items
            WHERE tenant_id = bomi.current_tenant_id()
              AND bomi.scope_within_operating_business(scope_type, scope_id)`,
        );
        expect(items.rows.map((r) => r.id)).toContain(itemA);
        expect(items.rows.map((r) => r.id)).not.toContain(itemB);
      });
      const between = await admin.query<{ v: string }>(
        `SELECT NULLIF(current_setting('bomi.operating_business_id', true), '') AS v`,
      );
      expect(between.rows[0]?.v ?? "").toBe("");
      await runJobWithWorkerOperatingContext(admin, jobB, async () => {
        const g = await admin.query<{ v: string }>(
          `SELECT NULLIF(current_setting('bomi.operating_business_id', true), '') AS v`,
        );
        capturedB = g.rows[0]?.v ?? "";
      });
      await admin.query("ROLLBACK");
    } catch (error) {
      await admin.query("ROLLBACK");
      throw error;
    }
    expect(capturedA).toBe(businessA);
    expect(capturedB).toBe(businessB);
  });

  it("WP08 — Recruitment lists isolate operating business (D Sams / Acme pattern)", async () => {
    const asA = await request(app.getHttpServer())
      .get("/api/v1/recruitment/applications")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const appIdsA = (asA.body as Array<{ id: string }>).map((r) => r.id);
    expect(appIdsA).toContain(wp08AppA);

    const asB = await request(app.getHttpServer())
      .get("/api/v1/recruitment/applications")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    expect((asB.body as unknown[]).length).toBe(0);

    const openingsA = await request(app.getHttpServer())
      .get("/api/v1/recruitment/openings")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    expect((openingsA.body as Array<{ id: string }>).some((r) => r.id === wp08OpeningA)).toBe(true);

    await request(app.getHttpServer())
      .get(`/api/v1/recruitment/openings/${wp08OpeningA}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/recruitment/applications/${wp08AppA}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/recruitment/applications")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .query({ businessId: businessA })
      .expect(403);
  });

  it("WP08 — Workforce structure lists isolate operating business", async () => {
    const deptsB = await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    const deptIds = (deptsB.body as Array<{ id: string }>).map((r) => r.id);
    expect(deptIds).toContain(wp08DeptB);
    expect(deptIds).not.toContain(wp08DeptA);

    const deptsA = await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    expect((deptsA.body as Array<{ id: string }>).map((r) => r.id)).toContain(wp08DeptA);
  });

  it("WP08 — Tenant access grants remain listable with operating business set", async () => {
    const grants = await request(app.getHttpServer())
      .get("/api/v1/organisation/access-grants")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    expect((grants.body as unknown[]).length).toBeGreaterThan(0);
    const scopes = (grants.body as Array<{ scope_type: string; scope_id: string | null }>).filter(
      (row) => row.scope_type === "business" && row.scope_id,
    );
    expect(scopes.every((row) => row.scope_id === businessB)).toBe(true);
  });

  it("WP09 — Workflow task lists isolate operating business", async () => {
    const asA = await request(app.getHttpServer())
      .get("/api/v1/workflow/tasks")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const idsA = (asA.body as Array<{ id: string }>).map((r) => r.id);
    expect(idsA).toContain(wp09TaskA);
    expect(idsA).not.toContain(wp09TaskB);

    await request(app.getHttpServer())
      .get(`/api/v1/workflow/tasks/${wp09TaskB}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("WP09 — Organisation businesses and directory respect operating context", async () => {
    const businesses = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    expect((businesses.body as Array<{ id: string }>).map((r) => r.id)).toEqual([businessA]);

    const directory = await request(app.getHttpServer())
      .get("/api/v1/organisation/directory/user-accounts")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const directoryIds = (directory.body as Array<{ id: string }>).map((r) => r.id);
    expect(directoryIds).not.toContain(wp09BizOnlyUser);
  });

  it("WP09 — Effective permissions preview rejects sibling business scope", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/organisation/directory/effective-permissions")
      .query({
        actorUserAccountId: user,
        scopeType: "business",
        scopeId: businessB,
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("WP09 — Staff onboarding rejects sibling business scope under operating context", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/workforce/staff-onboarding")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .send({
        email: "forged-wp09@example.com",
        legalName: "Forged Invite",
        scopeType: "business",
        scopeId: businessB,
      })
      .expect(403);
  });

  it("WP11 — Commerce storefront list isolates operating business", async () => {
    const asA = await request(app.getHttpServer())
      .get("/api/v1/commerce/storefronts")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const sfIds = (asA.body as Array<{ id: string }>).map((row) => row.id);
    expect(sfIds).toContain(wp11SfA);
    expect(sfIds).not.toContain(wp11SfB);

    await request(app.getHttpServer())
      .get(`/api/v1/commerce/storefronts/${wp11SfB}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("WP11 — Commerce orders list isolates operating business", async () => {
    const asB = await request(app.getHttpServer())
      .get("/api/v1/commerce/orders")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    const refs = (
      asB.body as Array<{ reference?: string; publicReference?: string; public_reference?: string }>
    ).map((row) => row.reference ?? row.publicReference ?? row.public_reference ?? "");
    expect(refs).toContain("ORD-B2B2B2B2B2");
    expect(refs).not.toContain("ORD-A1A1A1A1A1");

    await request(app.getHttpServer())
      .get(`/api/v1/commerce/orders/${wp11OrderA}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(403);
  });

  it("WP11 — Permission grants reject ineligible industry codes at business scope", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organisation/permission-grants")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .send({
        actorUserAccountId: wp09BizOnlyUser,
        permissionCodes: ["hospitality.read"],
        scopeType: "business",
        scopeId: businessB,
      })
      .expect(400);
  });

  it("WP11 — BOMI_ENFORCE_MODULE_ELIGIBILITY=0 skips eligibility refusal", async () => {
    const previous = process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
    process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY = "0";
    try {
      const enforced = await request(app.getHttpServer())
        .post("/api/v1/organisation/permission-grants")
        .set("authorization", auth())
        .set("x-tenant-id", tenant)
        .set("x-operating-business-id", businessB)
        .send({
          actorUserAccountId: wp09BizOnlyUser,
          permissionCodes: ["hospitality.read"],
          scopeType: "business",
          scopeId: businessB,
        });
      const body = enforced.body as { message?: string; code?: string };
      expect(String(body.message ?? "")).not.toMatch(/not eligible/i);
      expect(body.code).not.toBe("permission_not_eligible");
    } finally {
      if (previous === undefined) delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
      else process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY = previous;
    }
  });

  it("WP11 — Cross-business order status mutation denied under operating context", async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/commerce/orders/${wp11OrderA}/status`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .send({ status: "confirmed", reason: "wp11-forged" })
      .expect(403);
  });

  it("WP11 — Role template apply rejects ineligible codes at construction business", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organisation/role-templates/business_hospitality_read/apply")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .send({
        actorUserAccountId: wp09BizOnlyUser,
        scopeType: "business",
        scopeId: businessB,
      })
      .expect(400);
  });
});