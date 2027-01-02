/**
 * BL-03 — Business & Tenant Lifecycle Management
 * Dedicated Disposable PostgreSQL + Real NestJS HTTP + Direct RLS/Worker Enforcement Suite.
 *
 * Covers:
 * - Tenant-root lifecycle authority only (access.manage_grants or shared.manage_organisation),
 *   business-scoped admin/ordinary member/revoked-grant/cross-tenant denial.
 * - Operating business active <-> suspended, active/suspended -> archived, archived terminal,
 *   last-active-business warning without auto-suspending the tenant, locked idempotency/audit.
 * - Non-destructive storefront/recruitment/notification/AI worker gating and reactivation.
 * - Tenant active <-> suspended, suspended-tenant recovery allow-list, ordinary API blocking,
 *   session payload, tenant discovery, public unavailability and reactivation.
 * - Legal entity archive protection, BL-02 immutability preservation, FORCE RLS, audit rows.
 */
import { createHmac, randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import {
  canonicalRequest,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  hashSecret,
  signRequest,
} from "../src/infrastructure/storefront/credential-crypto";
import { createServer } from "../src/main";

const enabled = Boolean(
  process.env.DATABASE_URL_APP &&
  process.env.DATABASE_ADMIN_URL &&
  process.env.STOREFRONT_CREDENTIAL_KEY,
);
const describeDb = enabled ? describe : describe.skip;

const tenant1 = "b1030001-0000-4000-8000-000000000001";
const tenant2 = "b1030002-0000-4000-8000-000000000002";
const le1 = "b1030001-0000-4000-8000-000000000010";
const le2 = "b1030002-0000-4000-8000-000000000010";
const bizA = "b1030001-0000-4000-8000-0000000000a1";
const bizB = "b1030001-0000-4000-8000-0000000000b1";
const bizT2 = "b1030002-0000-4000-8000-000000000020";
const storefrontA = "b1030001-0000-4000-8000-0000000000c1";
const credentialId = "b1030001-0000-4000-8000-0000000000c2";
const openingA = "b1030001-0000-4000-8000-0000000000d1";
const workflowTaskA = "b1030001-0000-4000-8000-0000000000e1";
const notificationA = "b1030001-0000-4000-8000-0000000000f1";
const aiConnection = "b1030001-0000-4000-8000-0000000000f2";
const aiModel = "b1030001-0000-4000-8000-0000000000f3";
const aiRunA = "b1030001-0000-4000-8000-0000000000f4";

const adminManage = "b1031001-0000-4000-8000-000000000001";
const adminShared = "b1031001-0000-4000-8000-000000000002";
const bizAdmin = "b1031001-0000-4000-8000-000000000003";
const ordinaryMember = "b1031001-0000-4000-8000-000000000004";
const revocableAdmin = "b1031001-0000-4000-8000-000000000005";
const tenant2Admin = "b1031002-0000-4000-8000-000000000001";

const subjectAdminManage = "b1032001-0000-4000-8000-000000000001";
const subjectAdminShared = "b1032001-0000-4000-8000-000000000002";
const subjectBizAdmin = "b1032001-0000-4000-8000-000000000003";
const subjectOrdinary = "b1032001-0000-4000-8000-000000000004";
const subjectRevocable = "b1032001-0000-4000-8000-000000000005";
const subjectTenant2Admin = "b1032002-0000-4000-8000-000000000001";

const grantAdminManage = "b1033001-0000-4000-8000-000000000001";
const grantAdminShared = "b1033001-0000-4000-8000-000000000002";
const grantBizAdmin = "b1033001-0000-4000-8000-000000000003";
const grantRevocable = "b1033001-0000-4000-8000-000000000004";
const grantTenant2Admin = "b1033002-0000-4000-8000-000000000001";
const workforceGrantOrdinary = "b1033001-0000-4000-8000-000000000010";

const secret = process.env.SUPABASE_JWT_SECRET ?? "bl-03-test-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

const subjectByUser: Record<string, string> = {
  [adminManage]: subjectAdminManage,
  [adminShared]: subjectAdminShared,
  [bizAdmin]: subjectBizAdmin,
  [ordinaryMember]: subjectOrdinary,
  [revocableAdmin]: subjectRevocable,
  [tenant2Admin]: subjectTenant2Admin,
};

function jwt(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function authHeaders(userId: string, tenantId: string, operatingBusinessId?: string) {
  return {
    authorization: `Bearer ${jwt(subjectByUser[userId]!)}`,
    "x-tenant-id": tenantId,
    ...(operatingBusinessId ? { "x-operating-business-id": operatingBusinessId } : {}),
  };
}

describeDb("BL-03 — Business & Tenant Lifecycle Management", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };
  const credential = {
    keyPrefix: "",
    secret: "",
  };
  let signedIpCounter = 10;

  jest.setTimeout(180_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.STOREFRONT_CREDENTIAL_KEY ??= Buffer.alloc(32, 7).toString("base64");
    process.env.STOREFRONT_CREDENTIAL_KEY_VERSION ??= "1";
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "1";
    process.env.BOMI_RECRUITMENT_TEST_INGRESS = "0";
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;

    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();

    credential.keyPrefix = generateCredentialKeyPrefix();
    credential.secret = randomBytes(32).toString("base64url");

    await seed();

    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  async function seed() {
    const encrypted = encryptSigningSecret(credential.secret);
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");

    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
         ($1, 'BL03 Host Holdings Ltd', 'active'),
         ($2, 'BL03 Unrelated Tenant Ltd', 'active')`,
      [tenant1, tenant2],
    );

    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $7, 'active'),
         ($2, $8, 'active'),
         ($3, $9, 'active'),
         ($4, $10, 'active'),
         ($5, $11, 'active'),
         ($6, $12, 'active')`,
      [
        adminManage,
        adminShared,
        bizAdmin,
        ordinaryMember,
        revocableAdmin,
        tenant2Admin,
        subjectAdminManage,
        subjectAdminShared,
        subjectBizAdmin,
        subjectOrdinary,
        subjectRevocable,
        subjectTenant2Admin,
      ],
    );

    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'),
         ($1, $4, 'active'),
         ($1, $5, 'active'),
         ($1, $6, 'active'),
         ($1, $7, 'active'),
         ($2, $8, 'active')`,
      [
        tenant1,
        tenant2,
        adminManage,
        adminShared,
        bizAdmin,
        ordinaryMember,
        revocableAdmin,
        tenant2Admin,
      ],
    );

    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'BL03 Host Legal Entity Ltd', 'active', $3),
         ($4, $5, 'BL03 Tenant Two Legal Entity Ltd', 'active', $6)`,
      [le1, tenant1, adminManage, le2, tenant2, tenant2Admin],
    );

    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'BL03 Alpha Bakery', 'active', $4),
         ($5, $2, $3, 'BL03 Beta Catering', 'active', $4),
         ($6, $7, $8, 'BL03 Tenant Two Business', 'active', $9)`,
      [bizA, tenant1, le1, adminManage, bizB, bizT2, tenant2, le2, tenant2Admin],
    );

    const permissions = await admin.query<{ id: string; code: string }>(
      `SELECT id, code FROM permissions WHERE code = ANY($1::text[])`,
      [["access.manage_grants", "shared.manage_organisation", "workforce.read"]],
    );
    const permId = (code: string) => {
      const row = permissions.rows.find((candidate) => candidate.code === code);
      if (!row) throw new Error(`Missing permission ${code}`);
      return row.id;
    };

    await admin.query(
      `INSERT INTO access_permission_grants
         (id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
       VALUES
         ($1, $2, $3, $4, 'tenant', NULL, 'active', $3, 'test_seed'),
         ($5, $2, $6, $7, 'tenant', NULL, 'active', $6, 'test_seed'),
         ($8, $2, $9, $4, 'business', $10, 'active', $9, 'test_seed'),
         ($11, $2, $12, $4, 'tenant', NULL, 'active', $12, 'test_seed'),
         ($13, $14, $15, $4, 'tenant', NULL, 'active', $15, 'test_seed')`,
      [
        grantAdminManage,
        tenant1,
        adminManage,
        permId("access.manage_grants"),
        grantAdminShared,
        adminShared,
        permId("shared.manage_organisation"),
        grantBizAdmin,
        bizAdmin,
        bizA,
        grantRevocable,
        revocableAdmin,
        grantTenant2Admin,
        tenant2,
        tenant2Admin,
      ],
    );

    await admin.query(
      `INSERT INTO workforce_permission_grants
         (id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, $4, 'business', $5, 'active', $6)`,
      [
        workforceGrantOrdinary,
        tenant1,
        ordinaryMember,
        permId("workforce.read"),
        bizA,
        adminManage,
      ],
    );

    await admin.query(
      `INSERT INTO commerce_storefronts
         (id, tenant_id, business_id, name, slug, status, publication_state, default_currency, time_zone, created_by)
       VALUES ($1, $2, $3, 'BL03 Alpha Storefront', 'bl03-alpha', 'active', 'published', 'NGN', 'Africa/Lagos', $4)`,
      [storefrontA, tenant1, bizA, adminManage],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled)
       VALUES ($1, $2, 'catalogue', true)`,
      [tenant1, storefrontA],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_credentials
         (id, tenant_id, storefront_id, name, key_prefix, secret_hash, signing_ciphertext,
          signing_iv, signing_tag, key_version, status, created_by)
       VALUES ($1, $2, $3, 'BL03 credential', $4, $5, $6, $7, $8, $9, 'active', $10)`,
      [
        credentialId,
        tenant1,
        storefrontA,
        credential.keyPrefix,
        hashSecret(credential.secret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        adminManage,
      ],
    );

    await admin.query(
      `INSERT INTO recruitment_business_settings
         (tenant_id, business_id, public_intake_enabled, test_intake_enabled, privacy_notice_version, updated_by)
       VALUES ($1, $2, true, false, '1.0', $3)`,
      [tenant1, bizA, adminManage],
    );
    await admin.query(
      `INSERT INTO recruitment_openings
         (id, tenant_id, business_id, storefront_id, slug, title, department_label, summary,
          status, scope_type, scope_id, created_by)
       VALUES ($1, $2, $3, $4, 'bl03-open-role', 'BL03 Open Role', 'Operations',
               'Preserved published opening for lifecycle verification.', 'published',
               'business', $3, $5)`,
      [openingA, tenant1, bizA, storefrontA, adminManage],
    );

    await admin.query(
      `INSERT INTO workflow_tasks
         (id, tenant_id, title, status, submitted_by, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'BL03 open task', 'submitted', $3, 'business', $4, $3)`,
      [workflowTaskA, tenant1, adminManage, bizA],
    );

    await admin.query(
      `INSERT INTO commerce_notifications
         (id, tenant_id, business_id, storefront_id, order_id, order_event_id,
          order_public_reference, customer_id, event_code, channel, status, recipient_masked,
          template_code, template_version, attempt_count, max_attempts, requeue_count, next_attempt_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'ORD-B103A1B2', NULL, 'order_placed', 'email',
               'queued', 'c***@example.test', 'order_status_email_v1', '1', 0, 5, 0,
               now() - interval '1 minute')`,
      [
        notificationA,
        tenant1,
        bizA,
        storefrontA,
        "b1030001-0000-4000-8000-0000000000f5",
        "b1030001-0000-4000-8000-0000000000f6",
      ],
    );

    await admin.query(
      `INSERT INTO ai_provider_connections
         (id, tenant_id, name, provider_key, ownership, endpoint_url, model_allowlist,
          scope_type, scope_id, owner_user_account_id, status)
       VALUES ($1, $2, 'BL03 Test Connection', 'openrouter', 'business_owned',
               'https://example.test/api', ARRAY['bl03-model'], 'business', $3, $4, 'active')`,
      [aiConnection, tenant1, bizA, adminManage],
    );
    await admin.query(
      `INSERT INTO ai_executable_models
         (id, tenant_id, connection_id, model_key, display_name, capabilities,
          context_window_tokens, max_output_tokens, input_cost_per_million_usd,
          output_cost_per_million_usd, scope_type, scope_id, owner_user_account_id, status)
       VALUES ($1, $2, $3, 'bl03-model', 'BL03 Model', ARRAY['analysis'], 8192, 1024, 0, 0,
               'business', $4, $5, 'active')`,
      [aiModel, tenant1, aiConnection, bizA, adminManage],
    );
    await admin.query(
      `INSERT INTO ai_task_runs
         (id, tenant_id, task_key, task_version, model_id, connection_id, idempotency_key,
          parameters, status, scope_type, scope_id, requested_by_user_account_id,
          owner_user_account_id, attempt, max_attempts, available_at)
       VALUES ($1, $2, 'inventory', 1, $3, $4, 'bl03-idem-key-0001', '{}'::jsonb, 'queued',
               'business', $5, $6, $6, 0, 3, now() - interval '1 minute')`,
      [aiRunA, tenant1, aiModel, aiConnection, bizA, adminManage],
    );

    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  function signedStorefrontHeaders(method: "GET" | "POST", path: string, body: unknown) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString("hex");
    const canonical = canonicalRequest({
      method,
      path,
      timestamp,
      nonce,
      body: method === "GET" ? null : body,
    });
    signedIpCounter += 1;
    return {
      "x-storefront-key": credential.keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(credential.secret, canonical),
      "x-forwarded-for": `198.51.100.${(signedIpCounter % 200) + 1}`,
    };
  }

  function storefrontReq(
    method: "GET" | "POST",
    path: string,
    options: { body?: unknown; idempotencyKey?: string } = {},
  ) {
    const body = options.body ?? null;
    const req =
      method === "GET"
        ? request(app.getHttpServer()).get(path)
        : request(app.getHttpServer()).post(path);
    for (const [key, value] of Object.entries(signedStorefrontHeaders(method, path, body))) {
      req.set(key, value);
    }
    if (options.idempotencyKey) req.set("idempotency-key", options.idempotencyKey);
    return body === null ? req : req.send(body as object);
  }

  function applicationBody(email: string) {
    return {
      openingSlug: "bl03-open-role",
      fullName: "BL03 Disposable Candidate",
      email,
      phone: "08000000000",
      location: "Okposi",
      experience: "1-2 years",
      availability: "Immediately",
      message: "Dedicated BL03 lifecycle verification application.",
      consent: true,
      privacyNoticeVersion: "1.0",
    };
  }

  const quoteBody = {
    items: [
      {
        productId: "b1030001-0000-4000-8000-000000009001",
        variantId: "b1030001-0000-4000-8000-000000009002",
        quantity: 1,
      },
    ],
    fulfilment: {
      method: "delivery",
      zoneId: "b1030001-0000-4000-8000-000000009003",
      slotId: "b1030001-0000-4000-8000-000000009004",
      address: {
        recipientName: "BL03 Customer",
        phone: "08000000000",
        line1: "12 Disposable Test Street",
        stateId: "b1030001-0000-4000-8000-000000009005",
      },
    },
  };
  const orderBody = {
    quoteId: "b1030001-0000-4000-8000-000000009010",
    customer: { fullName: "BL03 Customer", email: "bl03.order@example.test" },
    consents: [
      {
        policyVersionId: "b1030001-0000-4000-8000-000000009011",
        consentType: "privacy",
        granted: true,
      },
    ],
  };
  const paymentIntentBody = {
    orderId: "b1030001-0000-4000-8000-000000009010",
    checkoutMode: "redirect",
  };

  async function expectStorefrontUnavailable() {
    const checks: Array<
      | { method: "GET"; path: string }
      | { method: "POST"; path: string; body: unknown; idempotencyKey?: string }
    > = [
      { method: "GET", path: "/api/v1/storefront/catalogue" },
      {
        method: "GET",
        path: "/api/v1/storefront/catalogue/bl03-any-product",
      },
      { method: "GET", path: "/api/v1/storefront/policies" },
      { method: "GET", path: "/api/v1/storefront/site-content" },
      { method: "POST", path: "/api/v1/storefront/quotes", body: quoteBody },
      {
        method: "POST",
        path: "/api/v1/storefront/orders",
        body: orderBody,
        idempotencyKey: `bl03-order-${randomBytes(4).toString("hex")}`,
      },
      {
        method: "POST",
        path: "/api/v1/storefront/payments/intents",
        body: paymentIntentBody,
        idempotencyKey: `bl03-pay-${randomBytes(4).toString("hex")}`,
      },
      { method: "GET", path: "/api/v1/storefront/recruitment/status" },
      { method: "GET", path: "/api/v1/storefront/recruitment/openings" },
      { method: "GET", path: "/api/v1/storefront/recruitment/openings/bl03-open-role" },
      {
        method: "POST",
        path: "/api/v1/storefront/recruitment/applications",
        body: applicationBody(`blocked.${randomBytes(4).toString("hex")}@example.test`),
        idempotencyKey: `bl03-apply-${randomBytes(4).toString("hex")}`,
      },
    ];

    for (const check of checks) {
      const response = await storefrontReq(
        check.method,
        check.path,
        "body" in check ? { body: check.body, idempotencyKey: check.idempotencyKey } : undefined,
      );
      expect({
        method: check.method,
        path: check.path,
        status: response.status,
        code: response.body?.code,
      }).toEqual({
        method: check.method,
        path: check.path,
        status: 404,
        code: "storefront_unavailable",
      });
    }
  }

  async function expectPublicStorefrontAvailable() {
    const catalogue = await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(200);
    expect(catalogue.body.storefront.id).toBe(storefrontA);
    expect(Array.isArray(catalogue.body.products)).toBe(true);

    const policies = await storefrontReq("GET", "/api/v1/storefront/policies").expect(200);
    expect(Array.isArray(policies.body)).toBe(true);

    const site = await storefrontReq("GET", "/api/v1/storefront/site-content").expect(200);
    expect(site.body).toBeTruthy();

    const status = await storefrontReq("GET", "/api/v1/storefront/recruitment/status").expect(200);
    expect(status.body.publishedCount).toBeGreaterThanOrEqual(1);

    const openings = await storefrontReq("GET", "/api/v1/storefront/recruitment/openings").expect(
      200,
    );
    expect(openings.body.map((row: { slug: string }) => row.slug)).toContain("bl03-open-role");

    const opening = await storefrontReq(
      "GET",
      "/api/v1/storefront/recruitment/openings/bl03-open-role",
    ).expect(200);
    expect(opening.body.slug).toBe("bl03-open-role");
  }

  async function runAsApp(tenantId: string, userId: string, sql: string, params: unknown[] = []) {
    const client = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_app");
      await client.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenantId]);
      await client.query("SELECT set_config('bomi.user_account_id',$1,true)", [userId]);
      return await client.query(sql, params);
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      await client.end().catch(() => undefined);
    }
  }

  async function expectSqlCode(run: () => Promise<unknown>, expectedCode: string) {
    let actualCode: string | undefined;
    try {
      await run();
    } catch (error) {
      actualCode =
        typeof error === "object" && error !== null && "code" in error
          ? String((error as { code?: unknown }).code)
          : undefined;
    }
    expect(actualCode).toBe(expectedCode);
  }

  async function resetWorkers() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `UPDATE commerce_notifications
          SET status = 'queued', attempt_count = 0, lease_token = NULL, lease_expires_at = NULL,
              processing_started_at = NULL, updated_at = now()
        WHERE id = $1::uuid`,
      [notificationA],
    );
    await admin.query(
      `UPDATE ai_task_runs
          SET status = 'queued', attempt = 0, lease_owner = NULL, lease_token = NULL,
              lease_expires_at = NULL, started_at = NULL, completed_at = NULL,
              available_at = now() - interval '1 minute', updated_at = now()
        WHERE id = $1::uuid`,
      [aiRunA],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  async function workerClaimNotifications() {
    const url = process.env.DATABASE_URL_APP!.replace(
      "//bomi_login@",
      "//bomi_notification_worker_login@",
    );
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_notification_worker");
      const result = await client.query<{ notification_id: string }>(
        "SELECT * FROM bomi.notification_claim_due(10, 120)",
      );
      await client.query("COMMIT");
      return result.rows;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  async function workerClaimAi() {
    const url = process.env.DATABASE_URL_APP!.replace(
      "//bomi_login@",
      "//bomi_ai_task_worker_login@",
    );
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_ai_task_worker");
      const result = await client.query<{ claimed_run_id: string; claimed_scope_id: string }>(
        "SELECT * FROM bomi.claim_ai_task_run('bl03-worker', 30)",
      );
      await client.query("COMMIT");
      return result.rows;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  async function explicitAuditCount(action: string, objectId: string) {
    const result = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count
         FROM audit_events
        WHERE tenant_id = $1::uuid
          AND action = $2
          AND object_id = $3::uuid`,
      [tenant1, action, objectId],
    );
    return result.rows[0]?.count ?? 0;
  }

  // ---------------------------------------------------------------------------
  // 1. Schema, BL-02 immutability, FORCE RLS and legal entity protection
  // ---------------------------------------------------------------------------
  it("1. Preserves FORCE RLS, blocks direct bomi_app status mutation, and protects legal entity archival", async () => {
    const rlsRows = await admin.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
         FROM pg_class AS c
         JOIN pg_namespace AS n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])
        ORDER BY c.relname`,
      [
        [
          "businesses",
          "tenants",
          "legal_entities",
          "commerce_storefronts",
          "recruitment_openings",
          "commerce_notifications",
          "ai_task_runs",
          "audit_events",
        ],
      ],
    );
    expect(rlsRows.rows).toHaveLength(8);
    expect(rlsRows.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);

    const constraint = await admin.query<{ def: string }>(
      `SELECT pg_get_constraintdef(c.oid) AS def
         FROM pg_constraint AS c
         JOIN pg_class AS r ON r.oid = c.conrelid
         JOIN pg_namespace AS n ON n.oid = r.relnamespace
        WHERE n.nspname = 'public' AND r.relname = 'businesses'
          AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~* '\\mstatus\\M'`,
    );
    expect(constraint.rows[0]?.def ?? "").toContain("'suspended'");

    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "UPDATE businesses SET status = 'suspended' WHERE id = $1::uuid",
          [bizA],
        ),
      "42501",
    );
    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "UPDATE tenants SET status = 'suspended' WHERE id = $1::uuid",
          [tenant1],
        ),
      "42501",
    );
    // New legal-entity child integrity guard runs ahead of BL-02 immutability.
    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "UPDATE legal_entities SET status = 'archived' WHERE id = $1::uuid",
          [le1],
        ),
      "23514",
    );

    // Legal entity cannot be archived while a non-archived child business remains.
    await admin.query("BEGIN");
    try {
      await expectSqlCode(
        () =>
          admin.query("UPDATE legal_entities SET status = 'archived' WHERE id = $1::uuid", [le1]),
        "23514",
      );
    } finally {
      await admin.query("ROLLBACK");
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Authority matrix and cross-tenant isolation
  // ---------------------------------------------------------------------------
  it("2. Enforces tenant-root-only lifecycle authority, positive shared.manage_organisation, and cross-tenant isolation", async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=active`)
      .expect(401);

    const deniedBizAdmin = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(bizAdmin, tenant1))
      .expect(403);
    expect(deniedBizAdmin.body.code).toBe("permission_denied");

    const deniedOrdinary = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(403);
    expect(deniedOrdinary.body.code).toBe("permission_denied");

    const deniedTransition = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(bizAdmin, tenant1))
      .send({ status: "suspended" })
      .expect(403);
    expect(deniedTransition.body.code).toBe("permission_denied");

    const invalidStatus = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "invalid" })
      .expect(400);
    expect(invalidStatus.body.code).toBe("validation_failed");

    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          bizAdmin,
          "SELECT * FROM bomi.transition_business_lifecycle_status($1::uuid, 'suspended', 'direct')",
          [bizA],
        ),
      "42501",
    );
    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          ordinaryMember,
          "SELECT * FROM bomi.business_lifecycle_impact_counts($1::uuid)",
          [bizA],
        ),
      "42501",
    );

    // Cross-tenant admin is not a member of tenant1.
    const crossTenant = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(tenant2Admin, tenant1))
      .expect(403);
    expect(crossTenant.body.code).toBe("tenant_not_authorised");

    // Tenant1 admin cannot preview or mutate tenant2's business id.
    const missingBiz = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizT2}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(adminManage, tenant1))
      .expect(404);
    expect(missingBiz.body.code).toBe("business_not_found");
    const missingBizTransition = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizT2}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended" })
      .expect(404);
    expect(missingBizTransition.body.code).toBe("business_not_found");
    const t2Status = await admin.query<{ status: string }>(
      "SELECT status FROM businesses WHERE id = $1::uuid",
      [bizT2],
    );
    expect(t2Status.rows[0]?.status).toBe("active");

    // Tenant-root access.manage_grants previews counts accurately.
    const preview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(preview.body).toMatchObject({
      businessId: bizA,
      businessName: "BL03 Alpha Bakery",
      currentStatus: "active",
      targetStatus: "active",
      transitionAllowed: true,
      alreadyAtTarget: true,
      isTerminalTarget: false,
      willLeaveZeroActiveBusinesses: false,
      counts: {
        activeBusinessesTotal: 2,
        activeUsersWithGrants: 2,
        activeStorefronts: 1,
        publishedStorefronts: 1,
        publishedRecruitmentOpenings: 1,
        openWorkflowTasks: 1,
      },
    });
    expect(preview.body.warnings.join(" ")).toMatch(/already active/i);

    // Tenant-root shared.manage_organisation also authorises previews.
    const sharedPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(adminShared, tenant1))
      .expect(200);
    expect(sharedPreview.body.currentStatus).toBe("active");
    expect(sharedPreview.body.counts).toMatchObject({
      activeLegalEntities: 1,
      activeBusinesses: 2,
      suspendedBusinesses: 0,
      archivedBusinesses: 0,
      activeMemberships: 5,
      publishedStorefronts: 1,
      publishedRecruitmentOpenings: 1,
    });

    // Tenant-root business admin cannot be elevated by supplying an operating-business header.
    await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(bizAdmin, tenant1, bizA))
      .expect(403);
  });

  // ---------------------------------------------------------------------------
  // 3. Business transitions, last-active warning, exact idempotency and audit
  // ---------------------------------------------------------------------------
  it("3. Transitions business active<->suspended with last-active warning, non-destructive preservation, idempotency and audit", async () => {
    const previewSuspend = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(previewSuspend.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "suspended",
      transitionAllowed: true,
      alreadyAtTarget: false,
      willLeaveZeroActiveBusinesses: false,
      counts: { activeBusinessesTotal: 2, activeBusinessesRemainingAfter: 1 },
    });
    expect(previewSuspend.body.warnings.join(" ")).toMatch(/non-destructive/i);

    const beforeSuspendAudit = await explicitAuditCount("business_lifecycle_status_changed", bizA);
    const suspend = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Routine maintenance" })
      .expect(200);
    expect(suspend.body).toMatchObject({
      ok: true,
      id: bizA,
      status: "suspended",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: adminManage,
    });

    const preserved = await admin.query<{
      business_status: string;
      publication_state: string;
      opening_status: string;
      grant_status: string;
      task_status: string;
    }>(
      `SELECT b.status AS business_status,
              s.publication_state,
              o.status AS opening_status,
              g.status AS grant_status,
              t.status AS task_status
         FROM businesses b
         JOIN commerce_storefronts s ON s.id = $2::uuid
         JOIN recruitment_openings o ON o.id = $3::uuid
         JOIN access_permission_grants g ON g.id = $4::uuid
         JOIN workflow_tasks t ON t.id = $5::uuid
        WHERE b.id = $1::uuid`,
      [bizA, storefrontA, openingA, grantBizAdmin, workflowTaskA],
    );
    expect(preserved.rows[0]).toEqual({
      business_status: "suspended",
      publication_state: "published",
      opening_status: "published",
      grant_status: "active",
      task_status: "submitted",
    });

    const audited = await admin.query<{
      actor_user_account_id: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT actor_user_account_id, payload
         FROM audit_events
        WHERE tenant_id = $1::uuid
          AND action = 'business_lifecycle_status_changed'
          AND object_id = $2::uuid
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [tenant1, bizA],
    );
    expect(audited.rows[0]?.actor_user_account_id).toBe(adminManage);
    expect(audited.rows[0]?.payload).toMatchObject({
      business_id: bizA,
      previous_status: "active",
      status: "suspended",
      reason: "Routine maintenance",
    });
    expect(await explicitAuditCount("business_lifecycle_status_changed", bizA)).toBe(
      beforeSuspendAudit + 1,
    );

    // Idempotent repeat writes no additional explicit lifecycle audit row.
    const repeat = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Ignored on idempotent repeat" })
      .expect(200);
    expect(repeat.body).toMatchObject({
      status: "suspended",
      previousStatus: "suspended",
      alreadyApplied: true,
    });
    expect(await explicitAuditCount("business_lifecycle_status_changed", bizA)).toBe(
      beforeSuspendAudit + 1,
    );

    const previewReactivate = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(previewReactivate.body).toMatchObject({
      currentStatus: "suspended",
      targetStatus: "active",
      transitionAllowed: true,
      counts: { activeBusinessesTotal: 1, activeBusinessesRemainingAfter: 2 },
    });

    const reactivate = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active", reason: "Back online" })
      .expect(200);
    expect(reactivate.body).toMatchObject({
      status: "active",
      previousStatus: "suspended",
      alreadyApplied: false,
    });

    // Suspend again, then verify the last active business warning on the remaining business.
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended" })
      .expect(200);

    const lastWarnings = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(lastWarnings.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "suspended",
      transitionAllowed: true,
      willLeaveZeroActiveBusinesses: true,
      counts: { activeBusinessesTotal: 1, activeBusinessesRemainingAfter: 0 },
    });
    expect(lastWarnings.body.warnings.join(" ")).toMatch(/zero active operating businesses/i);
    expect(lastWarnings.body.warnings.join(" ")).toMatch(/will not be automatically suspended/i);

    // shared.manage_organisation holder can perform the transition.
    const sharedSuspend = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminShared, tenant1))
      .send({ status: "suspended", reason: "Last active business pause" })
      .expect(200);
    expect(sharedSuspend.body).toMatchObject({
      status: "suspended",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: adminShared,
    });

    const tenantAfter = await admin.query<{ status: string }>(
      "SELECT status FROM tenants WHERE id = $1::uuid",
      [tenant1],
    );
    expect(tenantAfter.rows[0]?.status).toBe("active");

    // Locked idempotency: concurrent suspensions of an active business yield one change + one idempotent replay.
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(200);
    const beforeConcurrentAudit = await explicitAuditCount(
      "business_lifecycle_status_changed",
      bizA,
    );
    const concurrent = await Promise.all([
      request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizA}/status`)
        .set(authHeaders(adminManage, tenant1))
        .send({ status: "suspended", reason: "Concurrent request A" }),
      request(app.getHttpServer())
        .patch(`/api/v1/organisation/businesses/${bizA}/status`)
        .set(authHeaders(adminManage, tenant1))
        .send({ status: "suspended", reason: "Concurrent request B" }),
    ]);
    expect(concurrent.map((response) => response.status)).toEqual([200, 200]);
    const appliedFlags = concurrent
      .map((response) => response.body.alreadyApplied as boolean)
      .sort();
    expect(appliedFlags).toEqual([false, true]);
    expect(await explicitAuditCount("business_lifecycle_status_changed", bizA)).toBe(
      beforeConcurrentAudit + 1,
    );

    // Restore both businesses for subsequent public availability tests.
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(200);

    // Invalid direct status returns SQLSTATE 22023.
    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "SELECT * FROM bomi.transition_business_lifecycle_status($1::uuid, 'invalid', NULL)",
          [bizA],
        ),
      "22023",
    );
  });

  // ---------------------------------------------------------------------------
  // 4. Archived terminal state and legal entity protection
  // ---------------------------------------------------------------------------
  it("4. Treats archived business status as terminal and blocks legal entity archive while active children exist", async () => {
    const previewArchive = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB}/lifecycle-preview?targetStatus=archived`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(previewArchive.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "archived",
      transitionAllowed: true,
      isTerminalTarget: true,
    });
    expect(previewArchive.body.warnings.join(" ")).toMatch(/irreversible/i);

    const archive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "archived", reason: "Permanent closure" })
      .expect(200);
    expect(archive.body).toMatchObject({
      status: "archived",
      previousStatus: "active",
      alreadyApplied: false,
    });

    const toActive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(409);
    expect(toActive.body.code).toBe("business_archived_terminal");

    const toSuspended = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended" })
      .expect(409);
    expect(toSuspended.body.code).toBe("business_archived_terminal");

    const idempotentArchive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizB}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "archived" })
      .expect(200);
    expect(idempotentArchive.body).toMatchObject({
      status: "archived",
      previousStatus: "archived",
      alreadyApplied: true,
    });

    const terminalPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(terminalPreview.body).toMatchObject({
      currentStatus: "archived",
      targetStatus: "active",
      transitionAllowed: false,
    });
    expect(terminalPreview.body.warnings.join(" ")).toMatch(/archived/i);

    // Terminal archived guard runs ahead of BL-02 immutability for all callers.
    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "UPDATE businesses SET status = 'active' WHERE id = $1::uuid",
          [bizB],
        ),
      "23514",
    );

    // Legal entity LE1 still has active child bizA, so archival is blocked.
    await admin.query("BEGIN");
    try {
      await expectSqlCode(
        () =>
          admin.query("UPDATE legal_entities SET status = 'archived' WHERE id = $1::uuid", [le1]),
        "23514",
      );
    } finally {
      await admin.query("ROLLBACK");
    }
  });

  // ---------------------------------------------------------------------------
  // 5. Worker lifecycle gating
  // ---------------------------------------------------------------------------
  it("5. Gates notification and AI worker claims for suspended businesses and restores them on reactivation", async () => {
    await resetWorkers();

    const activeNotifications = await workerClaimNotifications();
    expect(activeNotifications.map((row) => row.notification_id)).toEqual([notificationA]);
    await resetWorkers();

    const activeAi = await workerClaimAi();
    expect(activeAi.map((row) => row.claimed_run_id)).toEqual([aiRunA]);
    expect(activeAi[0]?.claimed_scope_id).toBe(bizA);
    await resetWorkers();

    // Suspend bizA: workers must not claim its preserved queued work.
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Worker gating check" })
      .expect(200);

    expect(await workerClaimNotifications()).toEqual([]);
    expect(await workerClaimAi()).toEqual([]);
    const preservedQueue = await admin.query<{
      notification_status: string;
      notification_attempts: number;
      ai_status: string;
      ai_attempts: number;
    }>(
      `SELECT n.status AS notification_status, n.attempt_count AS notification_attempts,
              a.status AS ai_status, a.attempt AS ai_attempts
         FROM commerce_notifications n, ai_task_runs a
        WHERE n.id = $1::uuid AND a.id = $2::uuid`,
      [notificationA, aiRunA],
    );
    expect(preservedQueue.rows[0]).toEqual({
      notification_status: "queued",
      notification_attempts: 0,
      ai_status: "queued",
      ai_attempts: 0,
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(200);

    const restoredNotifications = await workerClaimNotifications();
    expect(restoredNotifications.map((row) => row.notification_id)).toEqual([notificationA]);
    await resetWorkers();
    const restoredAi = await workerClaimAi();
    expect(restoredAi.map((row) => row.claimed_run_id)).toEqual([aiRunA]);
    await resetWorkers();

    // bomi_app cannot invoke worker claim functions directly.
    await expectSqlCode(
      () => runAsApp(tenant1, adminManage, "SELECT * FROM bomi.notification_claim_due(1, 120)"),
      "42501",
    );
    await expectSqlCode(
      () => runAsApp(tenant1, adminManage, "SELECT * FROM bomi.claim_ai_task_run('app', 30)"),
      "42501",
    );
  });

  // ---------------------------------------------------------------------------
  // 6. Public storefront & recruitment availability / non-destructive reactivation
  // ---------------------------------------------------------------------------
  it("6. Makes public storefront and recruitment unavailable on business suspension and restores preserved availability on reactivation", async () => {
    await expectPublicStorefrontAvailable();

    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Public availability check" })
      .expect(200);

    const publication = await admin.query<{ publication_state: string; opening_status: string }>(
      `SELECT s.publication_state, o.status AS opening_status
         FROM commerce_storefronts s
         JOIN recruitment_openings o ON o.id = $2::uuid
        WHERE s.id = $1::uuid`,
      [storefrontA, openingA],
    );
    expect(publication.rows[0]).toEqual({
      publication_state: "published",
      opening_status: "published",
    });

    await expectStorefrontUnavailable();

    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active", reason: "Restore public availability" })
      .expect(200);

    await expectPublicStorefrontAvailable();
    const application = await storefrontReq("POST", "/api/v1/storefront/recruitment/applications", {
      body: applicationBody("restored.bl03@example.test"),
      idempotencyKey: "bl03-restored-apply-key-01",
    }).expect(201);
    expect(application.body.reference).toMatch(/^APP-[A-F0-9]{10,16}$/);
  });

  // ---------------------------------------------------------------------------
  // 7. Tenant suspension, recovery allow-list, sessions, public & worker blocking
  // ---------------------------------------------------------------------------
  it("7. Suspends and reactivates a tenant through recovery routes while blocking ordinary APIs, public ingress and workers", async () => {
    const previewSuspend = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(previewSuspend.body).toMatchObject({
      tenantId: tenant1,
      legalName: "BL03 Host Holdings Ltd",
      currentStatus: "active",
      targetStatus: "suspended",
      transitionAllowed: true,
      alreadyAtTarget: false,
      counts: {
        activeLegalEntities: 1,
        activeBusinesses: 1,
        suspendedBusinesses: 0,
        archivedBusinesses: 1,
        activeMemberships: 5,
        publishedStorefronts: 1,
        publishedRecruitmentOpenings: 1,
      },
    });
    expect(previewSuspend.body.warnings.join(" ")).toMatch(/blocks all ordinary API/i);
    expect(previewSuspend.body.warnings.join(" ")).toMatch(/non-destructive/i);

    await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(bizAdmin, tenant1))
      .expect(403);

    const suspend = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Security investigation" })
      .expect(200);
    expect(suspend.body).toMatchObject({
      ok: true,
      id: tenant1,
      status: "suspended",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: adminManage,
    });

    const tenantRow = await admin.query<{ status: string }>(
      "SELECT status FROM tenants WHERE id = $1::uuid",
      [tenant1],
    );
    expect(tenantRow.rows[0]?.status).toBe("suspended");

    const tenantAudit = await admin.query<{
      actor_user_account_id: string;
      payload: Record<string, unknown>;
    }>(
      `SELECT actor_user_account_id, payload
         FROM audit_events
        WHERE tenant_id = $1::uuid
          AND action = 'tenant_lifecycle_status_changed'
          AND object_id = $1::uuid
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [tenant1],
    );
    expect(tenantAudit.rows[0]?.actor_user_account_id).toBe(adminManage);
    expect(tenantAudit.rows[0]?.payload).toMatchObject({
      tenant_id: tenant1,
      previous_status: "active",
      status: "suspended",
      reason: "Security investigation",
    });

    // Session payload: tenant-root admin can recover; ordinary members see denial state.
    const adminSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(adminManage, tenant1, bizA))
      .expect(200);
    expect(adminSession.body).toMatchObject({
      tenantId: tenant1,
      tenantStatus: "suspended",
      canRecoverSuspendedTenant: true,
      tenantLegalName: "BL03 Host Holdings Ltd",
      operatingBusinessId: null,
      displayName: null,
    });
    const ordinarySession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(200);
    expect(ordinarySession.body).toMatchObject({
      tenantStatus: "suspended",
      canRecoverSuspendedTenant: false,
      operatingBusinessId: null,
      displayName: null,
    });
    await request(app.getHttpServer()).get("/api/v1/auth/session").expect(401);

    // Suspended tenant discovery is limited to tenant-root administrators.
    const adminTenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(adminTenants.body).toEqual([{ tenantId: tenant1, legalName: "BL03 Host Holdings Ltd" }]);
    const ordinaryTenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(200);
    expect(ordinaryTenants.body).toEqual([]);
    const bizAdminTenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(bizAdmin, tenant1))
      .expect(200);
    expect(bizAdminTenants.body).toEqual([]);

    const operatingContexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(operatingContexts.body).toEqual([]);

    // Ordinary routes are blocked for all actors including tenant-root admins.
    const ordinaryRoute = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(403);
    expect(ordinaryRoute.body.code).toBe("tenant_suspended");
    const adminOrdinaryRoute = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(adminManage, tenant1))
      .expect(403);
    expect(adminOrdinaryRoute.body.code).toBe("tenant_suspended");

    const businessPreviewBlocked = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(adminManage, tenant1))
      .expect(403);
    expect(businessPreviewBlocked.body.code).toBe("tenant_suspended");
    const businessTransitionBlocked = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended" })
      .expect(403);
    expect(businessTransitionBlocked.body.code).toBe("tenant_suspended");

    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          adminManage,
          "SELECT * FROM bomi.transition_business_lifecycle_status($1::uuid, 'suspended', 'while tenant suspended')",
          [bizA],
        ),
      "42501",
    );

    // Tenant profile read is recovery-allowed for tenant-root admins only.
    const adminTenantRead = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant")
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(adminTenantRead.body).toMatchObject({ id: tenant1, status: "suspended" });
    const ordinaryTenantRead = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(403);
    expect(ordinaryTenantRead.body.code).toBe("tenant_suspended");

    const recoveryPreview = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=active")
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(recoveryPreview.body).toMatchObject({
      currentStatus: "suspended",
      targetStatus: "active",
      transitionAllowed: true,
      alreadyAtTarget: false,
    });

    // Public storefront and recruitment are customer-safe unavailable.
    await expectStorefrontUnavailable();

    // Workers halt for the suspended tenant and preserve queued work.
    await resetWorkers();
    expect(await workerClaimNotifications()).toEqual([]);
    expect(await workerClaimAi()).toEqual([]);

    // Ordinary/business-scoped actors cannot reactivate.
    const ordinaryReactivate = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(ordinaryMember, tenant1))
      .send({ status: "active" })
      .expect(403);
    expect(ordinaryReactivate.body.code).toBe("permission_denied");
    await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(bizAdmin, tenant1))
      .send({ status: "active" })
      .expect(403);

    // Tenant-root admin reactivates through the authenticated recovery route.
    const reactivate = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active", reason: "Investigation resolved" })
      .expect(200);
    expect(reactivate.body).toMatchObject({
      ok: true,
      id: tenant1,
      status: "active",
      previousStatus: "suspended",
      alreadyApplied: false,
      actorUserAccountId: adminManage,
    });

    const activeSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(adminManage, tenant1, bizA))
      .expect(200);
    expect(activeSession.body).toMatchObject({
      tenantStatus: "active",
      canRecoverSuspendedTenant: false,
      operatingBusinessId: bizA,
    });
    expect(activeSession.body.displayName).toBeNull();

    const ordinaryBusinesses = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(200);
    expect(
      (ordinaryBusinesses.body as Array<{ id: string; status: string }>).find(
        (row) => row.id === bizA,
      )?.status,
    ).toBe("active");

    const activeSessionsForMember = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(ordinaryMember, tenant1))
      .expect(200);
    expect(activeSessionsForMember.body).toMatchObject({
      tenantStatus: "active",
      canRecoverSuspendedTenant: false,
    });

    await expectPublicStorefrontAvailable();
    expect((await workerClaimNotifications()).map((row) => row.notification_id)).toEqual([
      notificationA,
    ]);
    await resetWorkers();
    expect((await workerClaimAi()).map((row) => row.claimed_run_id)).toEqual([aiRunA]);
    await resetWorkers();

    const reactivationAudit = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload
         FROM audit_events
        WHERE tenant_id = $1::uuid
          AND action = 'tenant_lifecycle_status_changed'
          AND object_id = $1::uuid
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [tenant1],
    );
    expect(reactivationAudit.rows[0]?.payload).toMatchObject({
      previous_status: "suspended",
      status: "active",
      reason: "Investigation resolved",
    });
  });

  // ---------------------------------------------------------------------------
  // 8. Revoked tenant-root grant loses lifecycle authority immediately
  // ---------------------------------------------------------------------------
  it("8. Revoked tenant-root grant loses lifecycle authority immediately while preserving audit and records", async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/access-grants/${grantRevocable}`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "revoked" })
      .expect(200);

    const grant = await admin.query<{ status: string }>(
      "SELECT status FROM access_permission_grants WHERE id = $1::uuid",
      [grantRevocable],
    );
    expect(grant.rows[0]?.status).toBe("revoked");

    const deniedPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(revocableAdmin, tenant1))
      .expect(403);
    expect(deniedPreview.body.code).toBe("permission_denied");

    const deniedTransition = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(revocableAdmin, tenant1))
      .send({ status: "suspended" })
      .expect(403);
    expect(deniedTransition.body.code).toBe("permission_denied");

    const deniedTenant = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(revocableAdmin, tenant1))
      .send({ status: "suspended" })
      .expect(403);
    expect(deniedTenant.body.code).toBe("permission_denied");

    await expectSqlCode(
      () =>
        runAsApp(
          tenant1,
          revocableAdmin,
          "SELECT * FROM bomi.transition_business_lifecycle_status($1::uuid, 'suspended', 'revoked')",
          [bizA],
        ),
      "42501",
    );

    const statuses = await admin.query<{ business_status: string; tenant_status: string }>(
      `SELECT b.status AS business_status, t.status AS tenant_status
         FROM businesses b JOIN tenants t ON t.id = b.tenant_id
        WHERE b.id = $1::uuid`,
      [bizA],
    );
    expect(statuses.rows[0]).toEqual({ business_status: "active", tenant_status: "active" });

    // Historical lifecycle audit remains intact after revocation.
    expect(await explicitAuditCount("business_lifecycle_status_changed", bizA)).toBeGreaterThan(0);
    expect(await explicitAuditCount("tenant_lifecycle_status_changed", tenant1)).toBeGreaterThan(0);
  });

  // ---------------------------------------------------------------------------
  // 9. Last-active-business archival and suspended -> archived transition
  // ---------------------------------------------------------------------------
  it("9. Archives the last active business from active/suspended while warning explicitly and preserving configuration", async () => {
    const lastActiveArchivePreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=archived`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(lastActiveArchivePreview.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "archived",
      transitionAllowed: true,
      isTerminalTarget: true,
      willLeaveZeroActiveBusinesses: true,
      counts: { activeBusinessesTotal: 1, activeBusinessesRemainingAfter: 0 },
    });
    expect(lastActiveArchivePreview.body.warnings.join(" ")).toMatch(
      /zero active operating businesses/i,
    );
    expect(lastActiveArchivePreview.body.warnings.join(" ")).toMatch(
      /will not be automatically suspended/i,
    );

    // Suspend the last active business, then archive it from suspended.
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "suspended", reason: "Prepare archival" })
      .expect(200);

    const suspendedArchivePreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA}/lifecycle-preview?targetStatus=archived`)
      .set(authHeaders(adminManage, tenant1))
      .expect(200);
    expect(suspendedArchivePreview.body).toMatchObject({
      currentStatus: "suspended",
      targetStatus: "archived",
      transitionAllowed: true,
      isTerminalTarget: true,
    });

    const archivedFromSuspended = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "archived", reason: "Archive after suspension" })
      .expect(200);
    expect(archivedFromSuspended.body).toMatchObject({
      status: "archived",
      previousStatus: "suspended",
      alreadyApplied: false,
    });

    const preserved = await admin.query<{
      business_status: string;
      tenant_status: string;
      publication_state: string;
      opening_status: string;
      grant_status: string;
      task_status: string;
    }>(
      `SELECT b.status AS business_status,
              t.status AS tenant_status,
              s.publication_state,
              o.status AS opening_status,
              g.status AS grant_status,
              wt.status AS task_status
         FROM businesses b
         JOIN tenants t ON t.id = b.tenant_id
         JOIN commerce_storefronts s ON s.id = $2::uuid
         JOIN recruitment_openings o ON o.id = $3::uuid
         JOIN access_permission_grants g ON g.id = $4::uuid
         JOIN workflow_tasks wt ON wt.id = $5::uuid
        WHERE b.id = $1::uuid`,
      [bizA, storefrontA, openingA, grantBizAdmin, workflowTaskA],
    );
    expect(preserved.rows[0]).toEqual({
      business_status: "archived",
      tenant_status: "active",
      publication_state: "published",
      opening_status: "published",
      grant_status: "active",
      task_status: "submitted",
    });

    await expectStorefrontUnavailable();

    const terminal = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA}/status`)
      .set(authHeaders(adminManage, tenant1))
      .send({ status: "active" })
      .expect(409);
    expect(terminal.body.code).toBe("business_archived_terminal");

    // Archived business worker work remains queued and is never claimed.
    await resetWorkers();
    expect(await workerClaimNotifications()).toEqual([]);
    expect(await workerClaimAi()).toEqual([]);
  });
});
