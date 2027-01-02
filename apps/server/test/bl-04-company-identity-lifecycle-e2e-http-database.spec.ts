/**
 * BL-04 — Final Multi-Business End-to-End Lifecycle Integration & Acceptance
 * Dedicated Disposable PostgreSQL + Real NestJS HTTP + Direct RLS/DB Enforcement Suite.
 *
 * Exercises accepted BL-01, BL-02, BL-03, CI-03, MB-WP09 and MB-WP11 capabilities as one
 * integrated system: Model A (two businesses across two legal entities), Model B
 * (independent tenant), switching, profile management, lifecycle transitions, security,
 * audit integrity, sibling continuity, and recruitment/workforce/workflow/commerce linking.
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

const hostTenant = "b1040001-0000-4000-8000-000000000001";
const tenant2 = "b1040002-0000-4000-8000-000000000002";
const leExisting = "b1040001-0000-4000-8000-000000000010";
const le2 = "b1040002-0000-4000-8000-000000000010";
const biz2 = "b1040002-0000-4000-8000-000000000020";

const adminUser = "b1041001-0000-4000-8000-000000000001";
const sharedAdmin = "b1041001-0000-4000-8000-000000000002";
const initiator = "b1041001-0000-4000-8000-000000000003";
const reviewer = "b1041001-0000-4000-8000-000000000004";
const bootstrapAdmin = "b1041001-0000-4000-8000-000000000005";
const bizAdminA = "b1041001-0000-4000-8000-000000000006";
const ordinary = "b1041001-0000-4000-8000-000000000007";
const outsiderAdmin = "b1041002-0000-4000-8000-000000000001";

const subAdmin = "b1042001-0000-4000-8000-000000000001";
const subSharedAdmin = "b1042001-0000-4000-8000-000000000002";
const subInitiator = "b1042001-0000-4000-8000-000000000003";
const subReviewer = "b1042001-0000-4000-8000-000000000004";
const subBootstrapAdmin = "b1042001-0000-4000-8000-000000000005";
const subBizAdminA = "b1042001-0000-4000-8000-000000000006";
const subOrdinary = "b1042001-0000-4000-8000-000000000007";
const subOutsiderAdmin = "b1042002-0000-4000-8000-000000000001";

const storefrontId = "b1040001-0000-4000-8000-0000000000c1";
const credentialId = "b1040001-0000-4000-8000-0000000000c2";
const categoryId = "b1040001-0000-4000-8000-0000000000d1";
const productId = "b1040001-0000-4000-8000-0000000000e1";
const variantId = "b1040001-0000-4000-8000-0000000000e2";
const priceListId = "b1040001-0000-4000-8000-0000000000f1";
const priceId = "b1040001-0000-4000-8000-0000000000f2";
const storefrontCatalogueId = "b1040001-0000-4000-8000-0000000000f3";

const secret = process.env.SUPABASE_JWT_SECRET ?? "bl-04-e2e-test-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function jwt(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function authHeaders(sub: string, tenantId: string, operatingBusinessId?: string) {
  return {
    authorization: `Bearer ${jwt(sub)}`,
    "x-tenant-id": tenantId,
    ...(operatingBusinessId ? { "x-operating-business-id": operatingBusinessId } : {}),
  };
}

describeDb("BL-04 — Final Multi-Business End-to-End Lifecycle Integration", () => {
  let app: INestApplication;
  let admin: Client;
  let appClient: Client;
  const oldEnv = { ...process.env };

  let bizA1 = "";
  let newLeId = "";
  let bizA2 = "";
  let modelBTenant = "";
  let bizB1 = "";
  let accessManagePermissionId = "";
  let bizAdminAGrantId = "";
  let departmentA1Id = "";
  let departmentA2Id = "";
  let memberA1Id = "";
  let openingId = "";
  const openingSlug = "bl04-e2e-role";
  let activationA2Id = "";
  let applicationReference = "";
  let storefrontCredentialPrefix = "";
  let storefrontCredentialSecret = "";

  jest.setTimeout(180_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "1";
    process.env.BOMI_RECRUITMENT_TEST_INGRESS = "0";
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;

    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    appClient = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await appClient.connect();

    await seedStatic();
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await appClient?.end().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  async function seedStatic() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status, display_time_zone, display_time_zone_label) VALUES
         ($1, 'BL04 Host Group Holdings Ltd', 'active', 'Africa/Lagos', 'Nigeria'),
         ($2, 'BL04 Unrelated Tenant Two Ltd', 'active', 'Africa/Lagos', 'Nigeria')`,
      [hostTenant, tenant2],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $9, 'active'),
         ($2, $10, 'active'),
         ($3, $11, 'active'),
         ($4, $12, 'active'),
         ($5, $13, 'active'),
         ($6, $14, 'active'),
         ($7, $15, 'active'),
         ($8, $16, 'active')`,
      [
        adminUser,
        sharedAdmin,
        initiator,
        reviewer,
        bootstrapAdmin,
        bizAdminA,
        ordinary,
        outsiderAdmin,
        subAdmin,
        subSharedAdmin,
        subInitiator,
        subReviewer,
        subBootstrapAdmin,
        subBizAdminA,
        subOrdinary,
        subOutsiderAdmin,
      ],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'),
         ($1, $4, 'active'),
         ($1, $5, 'active'),
         ($1, $6, 'active'),
         ($1, $7, 'active'),
         ($1, $8, 'active'),
         ($1, $9, 'active'),
         ($2, $10, 'active')`,
      [
        hostTenant,
        tenant2,
        adminUser,
        sharedAdmin,
        initiator,
        reviewer,
        bootstrapAdmin,
        bizAdminA,
        ordinary,
        outsiderAdmin,
      ],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, registration_number, jurisdiction, status, owner_user_account_id) VALUES
         ($1, $2, 'BL04 Existing Legal Entity Ltd', 'RC-BL04-EXIST', 'Nigeria', 'active', $3),
         ($4, $5, 'BL04 Unrelated Legal Entity Ltd', 'RC-BL04-T2', 'Nigeria', 'active', $6)`,
      [leExisting, hostTenant, adminUser, le2, tenant2, outsiderAdmin],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'BL04 Unrelated Business', 'active', $4)`,
      [biz2, tenant2, le2, outsiderAdmin],
    );

    const permissions = await admin.query<{ id: string; code: string }>(
      `SELECT id, code FROM permissions WHERE code = ANY($1::text[])`,
      [
        [
          "access.manage_grants",
          "shared.manage_organisation",
          "shared.initiate_business_activation",
          "workflow.read",
          "workflow.submit",
          "workflow.approve",
        ],
      ],
    );
    const perm = (code: string) => permissions.rows.find((row) => row.code === code)!.id;
    accessManagePermissionId = perm("access.manage_grants");

    await admin.query(
      `INSERT INTO access_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
       VALUES
         ($1, $2, $3, 'tenant', NULL, 'active', $2, 'bl04_seed'),
         ($1, $4, $5, 'tenant', NULL, 'active', $4, 'bl04_seed'),
         ($1, $6, $7, 'tenant', NULL, 'active', $6, 'bl04_seed'),
         ($8, $9, $3, 'tenant', NULL, 'active', $9, 'bl04_seed')`,
      [
        hostTenant,
        adminUser,
        perm("access.manage_grants"),
        sharedAdmin,
        perm("shared.manage_organisation"),
        initiator,
        perm("shared.initiate_business_activation"),
        tenant2,
        outsiderAdmin,
      ],
    );
    await admin.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'tenant', NULL, 'active', $4),
         ($1, $2, $5, 'tenant', NULL, 'active', $4),
         ($1, $6, $3, 'tenant', NULL, 'active', $4),
         ($1, $6, $7, 'tenant', NULL, 'active', $4)`,
      [
        hostTenant,
        initiator,
        perm("workflow.read"),
        adminUser,
        perm("workflow.submit"),
        reviewer,
        perm("workflow.approve"),
      ],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  async function seedCommerceFixtureForA1() {
    storefrontCredentialPrefix = generateCredentialKeyPrefix();
    storefrontCredentialSecret = randomBytes(32).toString("base64url");
    const encrypted = encryptSigningSecret(storefrontCredentialSecret);
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO commerce_storefronts
         (id, tenant_id, business_id, name, slug, status, publication_state, default_currency, time_zone, created_by, public_config)
       VALUES ($1, $2, $3, 'BL04 Alpha Storefront', 'bl04-alpha-store', 'active', 'published',
               'NGN', 'Africa/Lagos', $4, '{"openingHoursNote":"BL04 integrated storefront"}'::jsonb)`,
      [storefrontId, hostTenant, bizA1, adminUser],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_capabilities (tenant_id, storefront_id, capability, enabled)
       VALUES ($1, $2, 'catalogue', true)`,
      [hostTenant, storefrontId],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_credentials
         (id, tenant_id, storefront_id, name, key_prefix, secret_hash, signing_ciphertext,
          signing_iv, signing_tag, key_version, status, created_by)
       VALUES ($1, $2, $3, 'BL04 public credential', $4, $5, $6, $7, $8, $9, 'active', $10)`,
      [
        credentialId,
        hostTenant,
        storefrontId,
        storefrontCredentialPrefix,
        hashSecret(storefrontCredentialSecret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        adminUser,
      ],
    );
    await admin.query(
      `INSERT INTO commerce_categories
         (id, tenant_id, business_id, slug, name, status, created_by)
       VALUES ($1, $2, $3, 'bl04-catalogue', 'BL04 Catalogue', 'active', $4)`,
      [categoryId, hostTenant, bizA1, adminUser],
    );
    await admin.query(
      `INSERT INTO commerce_products
         (id, tenant_id, business_id, category_id, slug, name, description, product_type, status, created_by)
       VALUES ($1, $2, $3, $4, 'bl04-e2e-product', 'BL04 Signature Item',
               'Integrated BL04 product fixture', 'goods', 'active', $5)`,
      [productId, hostTenant, bizA1, categoryId, adminUser],
    );
    await admin.query(
      `INSERT INTO commerce_product_variants
         (id, tenant_id, product_id, sku, name, status)
       VALUES ($1, $2, $3, 'BL04-SKU-1', 'Standard', 'active')`,
      [variantId, hostTenant, productId],
    );
    await admin.query(
      `INSERT INTO commerce_price_lists
         (id, tenant_id, business_id, code, name, currency_code, status, is_default, created_by)
       VALUES ($1, $2, $3, 'bl04-default', 'BL04 Default NGN', 'NGN', 'active', true, $4)`,
      [priceListId, hostTenant, bizA1, adminUser],
    );
    await admin.query(
      `INSERT INTO commerce_prices
         (id, tenant_id, price_list_id, variant_id, amount_minor, tax_behavior)
       VALUES ($1, $2, $3, $4, 125000, 'unspecified')`,
      [priceId, hostTenant, priceListId, variantId],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_catalogue
         (id, tenant_id, storefront_id, product_id, price_list_id, status, position, published_at)
       VALUES ($1, $2, $3, $4, $5, 'published', 0, now())`,
      [storefrontCatalogueId, hostTenant, storefrontId, productId, priceListId],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  function signedStorefrontHeaders(
    method: "GET" | "POST",
    pathname: string,
    body: unknown,
    nonceSuffix?: string,
  ) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = `${randomBytes(12).toString("hex")}${nonceSuffix ?? ""}`;
    const canonical = canonicalRequest({
      method,
      path: pathname,
      timestamp,
      nonce,
      body: method === "GET" ? null : body,
    });
    return {
      "x-storefront-key": storefrontCredentialPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(storefrontCredentialSecret, canonical),
      accept: "application/json",
    };
  }

  function storefrontReq(
    method: "GET" | "POST",
    pathname: string,
    options: { body?: unknown; idempotencyKey?: string; nonceSuffix?: string } = {},
  ) {
    const body = options.body ?? null;
    const req =
      method === "GET"
        ? request(app.getHttpServer()).get(pathname)
        : request(app.getHttpServer()).post(pathname);
    for (const [key, value] of Object.entries(
      signedStorefrontHeaders(method, pathname, body, options.nonceSuffix),
    )) {
      req.set(key, value);
    }
    if (options.idempotencyKey) req.set("idempotency-key", options.idempotencyKey);
    return body === null ? req : req.send(body as object);
  }

  async function runAsApp(
    tenantId: string,
    userId: string,
    sql: string,
    params: unknown[] = [],
  ) {
    await appClient.query("BEGIN");
    try {
      await appClient.query("SET LOCAL ROLE bomi_app");
      await appClient.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
      await appClient.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
      return await appClient.query(sql, params);
    } finally {
      await appClient.query("ROLLBACK").catch(() => undefined);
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

  // ---------------------------------------------------------------------------
  // G1 — Model A new legal entity (F&B)
  // ---------------------------------------------------------------------------
  it("G1.1 Model A new legal entity activates F&B business with explicit activity and bootstrap admin", async () => {
    const initiatorEffective = await request(app.getHttpServer())
      .get("/api/v1/operational/effective-permissions")
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);
    expect(
      (initiatorEffective.body as Array<{ code: string }>).some(
        (row) => row.code === "access.manage_grants",
      ),
    ).toBe(false);

    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set(authHeaders(subInitiator, hostTenant))
      .send({ arrangement: "model_a" })
      .expect(201);
    const activationId = reqRes.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);

    const sessionRes = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set(authHeaders(subInitiator, hostTenant))
      .send({
        scopeType: "tenant",
        scopeId: null,
        draftContent: {
          arrangement: "model_a",
          business: {
            legalName: "BL04 New Legal Entity Ltd",
            operatingName: "BL04 Alpha Foods",
            registrationNumber: "RC-BL04-001",
            jurisdiction: "Nigeria",
            profile: "Integrated Model A F&B business",
          },
          ownerContact: {
            name: "BL04 Alpha Owner",
            email: "bl04.alpha@example.test",
            phone: "+2348000000401",
          },
          proposedLocation: { name: "BL04 Lagos Kitchen" },
          activation: {
            bootstrapAdminUserAccountId: bootstrapAdmin,
            industryModules: ["food_and_beverage"],
          },
        },
      })
      .expect(201);
    const sessionId = sessionRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/link-onboarding`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ onboardingSessionId: sessionId })
      .expect(200);

    const submitRes = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ expectedRevision: 1 })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/approve`)
      .set(authHeaders(subReviewer, hostTenant))
      .send({ revisionId: submitRes.body.revisionId, reason: "BL04 Model A F&B approval" })
      .expect(201);
    const approved = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);

    const activated = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ expectedRevision: Number(approved.body.revision) })
      .expect(200);
    expect(activated.body.status).toBe("activated");
    expect(activated.body.idempotent).toBe(false);
    newLeId = activated.body.legalEntityId as string;
    bizA1 = activated.body.businessId as string;

    const retry = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ expectedRevision: Number(approved.body.revision) })
      .expect(200);
    expect(retry.body.idempotent).toBe(true);
    expect(retry.body.businessId).toBe(bizA1);
    expect(retry.body.legalEntityId).toBe(newLeId);

    const stored = await admin.query<{
      business_status: string;
      owner_user_account_id: string;
      le_name: string;
      le_registration: string;
    }>(
      `SELECT b.status AS business_status, b.owner_user_account_id, le.name AS le_name,
              le.registration_number AS le_registration
         FROM businesses b JOIN legal_entities le ON le.id = b.legal_entity_id
        WHERE b.id = $1::uuid`,
      [bizA1],
    );
    expect(stored.rows[0]).toEqual({
      business_status: "active",
      owner_user_account_id: bootstrapAdmin,
      le_name: "BL04 New Legal Entity Ltd",
      le_registration: "RC-BL04-001",
    });

    const activities = await admin.query<{ module_code: string; status: string }>(
      `SELECT module_code, status FROM industry_module_activations
        WHERE tenant_id = $1::uuid AND scope_type = 'business' AND scope_id = $2::uuid
        ORDER BY module_code`,
      [hostTenant, bizA1],
    );
    expect(activities.rows).toEqual([{ module_code: "food_and_beverage", status: "active" }]);
  });

  // ---------------------------------------------------------------------------
  // G1 — Model A existing legal entity (Construction)
  // ---------------------------------------------------------------------------
  it("G1.2 Model A existing legal entity activates Construction business with explicit activity", async () => {
    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set(authHeaders(subInitiator, hostTenant))
      .send({ arrangement: "model_a" })
      .expect(201);
    const activationId = reqRes.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/confirm-owner`)
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);

    const sessionRes = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set(authHeaders(subInitiator, hostTenant))
      .send({
        scopeType: "tenant",
        scopeId: null,
        draftContent: {
          arrangement: "model_a",
          business: {
            existingLegalEntityId: leExisting,
            legalName: "BL04 Existing Legal Entity Ltd",
            operatingName: "BL04 Beta Builders",
          },
          ownerContact: {
            name: "BL04 Beta Owner",
            email: "bl04.beta@example.test",
            phone: "+2348000000402",
          },
          proposedLocation: { name: "BL04 Abuja Yard" },
          activation: {
            bootstrapAdminUserAccountId: bootstrapAdmin,
            industryModules: ["construction"],
          },
        },
      })
      .expect(201);
    const sessionId = sessionRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${activationId}/link-onboarding`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ onboardingSessionId: sessionId })
      .expect(200);
    const submitRes = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ expectedRevision: 1 })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/approve`)
      .set(authHeaders(subReviewer, hostTenant))
      .send({ revisionId: submitRes.body.revisionId, reason: "BL04 Model A construction approval" })
      .expect(201);
    const approved = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);
    const activated = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ expectedRevision: Number(approved.body.revision) })
      .expect(200);

    expect(activated.body.status).toBe("activated");
    expect(activated.body.legalEntityId).toBe(leExisting);
    bizA2 = activated.body.businessId as string;
    expect(bizA2).not.toBe(bizA1);

    const legalEntities = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM legal_entities WHERE tenant_id = $1::uuid`,
      [hostTenant],
    );
    expect(legalEntities.rows[0]?.count).toBe(2);

    const activities = await admin.query<{ module_code: string; status: string }>(
      `SELECT module_code, status FROM industry_module_activations
        WHERE tenant_id = $1::uuid AND scope_type = 'business' AND scope_id = $2::uuid
        ORDER BY module_code`,
      [hostTenant, bizA2],
    );
    expect(activities.rows).toEqual([{ module_code: "construction", status: "active" }]);
  });

  // ---------------------------------------------------------------------------
  // G1 — Model B independent tenant
  // ---------------------------------------------------------------------------
  it("G1.3 Model B provisions independent tenant, keeps no self-approval, and activates independent business", async () => {
    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set(authHeaders(subInitiator, hostTenant))
      .send({ arrangement: "model_b" })
      .expect(201);
    const requestId = reqRes.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${requestId}/confirm-owner`)
      .set(authHeaders(subInitiator, hostTenant))
      .expect(200);

    const provisioned = await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${requestId}/provision-independent`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ legalName: "BL04 Independent Tenant Ltd" })
      .expect(200);
    modelBTenant = provisioned.body.provisionedTenantId as string;
    expect(modelBTenant).toBeTruthy();
    expect(modelBTenant).not.toBe(hostTenant);

    const provisionRetry = await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${requestId}/provision-independent`)
      .set(authHeaders(subInitiator, hostTenant))
      .send({ legalName: "BL04 Independent Tenant Ltd" })
      .expect(200);
    expect(provisionRetry.body.idempotent).toBe(true);
    expect(provisionRetry.body.provisionedTenantId).toBe(modelBTenant);

    const bootstrapEffective = await request(app.getHttpServer())
      .get("/api/v1/operational/effective-permissions")
      .set(authHeaders(subInitiator, modelBTenant))
      .expect(200);
    const bootstrapCodes = (bootstrapEffective.body as Array<{ code: string }>).map(
      (row) => row.code,
    );
    expect(bootstrapCodes).toContain("access.manage_grants");
    expect(bootstrapCodes).toContain("workflow.read");
    expect(bootstrapCodes).toContain("workflow.submit");
    expect(bootstrapCodes).not.toContain("workflow.approve");

    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $2, 'active'), ($1, $3, 'active')`,
      [modelBTenant, reviewer, bootstrapAdmin],
    );
    const approvePermission = await admin.query<{ id: string }>(
      `SELECT id FROM permissions WHERE code = 'workflow.approve'`,
    );
    await admin.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'tenant', NULL, 'active', $4)`,
      [modelBTenant, reviewer, approvePermission.rows[0]!.id, initiator],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");

    const sessionRes = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set(authHeaders(subInitiator, modelBTenant))
      .send({
        scopeType: "tenant",
        scopeId: null,
        draftContent: {
          arrangement: "model_b",
          business: {
            legalName: "BL04 Independent Tenant Ltd",
            operatingName: "BL04 Independent Hotel",
          },
          ownerContact: {
            name: "BL04 Independent Owner",
            email: "bl04.independent@example.test",
            phone: "+2348000000403",
          },
          proposedLocation: { name: "BL04 Victoria Island Suites" },
          activation: {
            bootstrapAdminUserAccountId: bootstrapAdmin,
            industryModules: ["hospitality"],
          },
        },
      })
      .expect(201);
    const sessionId = sessionRes.body.id as string;
    const submit = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set(authHeaders(subInitiator, modelBTenant))
      .send({ expectedRevision: 1 })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/approve`)
      .set(authHeaders(subReviewer, modelBTenant))
      .send({ revisionId: submit.body.revisionId, reason: "BL04 Model B approval" })
      .expect(201);
    const approved = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set(authHeaders(subInitiator, modelBTenant))
      .expect(200);
    const activated = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set(authHeaders(subInitiator, modelBTenant))
      .send({ expectedRevision: Number(approved.body.revision) })
      .expect(200);
    expect(activated.body.status).toBe("activated");
    bizB1 = activated.body.businessId as string;

    const modelBRow = await admin.query<{ tenant_status: string; business_status: string; owner: string }>(
      `SELECT t.status AS tenant_status, b.status AS business_status, b.owner_user_account_id AS owner
         FROM businesses b JOIN tenants t ON t.id = b.tenant_id WHERE b.id = $1::uuid`,
      [bizB1],
    );
    expect(modelBRow.rows[0]).toEqual({
      tenant_status: "active",
      business_status: "active",
      owner: bootstrapAdmin,
    });

    const hostBusinesses = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect((hostBusinesses.body as Array<{ id: string }>).some((row) => row.id === bizB1)).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // G2 — Switching and profiles
  // ---------------------------------------------------------------------------
  it("G2. Tenant/business switching and organisation/business profile management respect scope and context", async () => {
    const contexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(subBootstrapAdmin, hostTenant))
      .expect(200);
    const contextRows = contexts.body as Array<{
      tenantId: string;
      businessId: string;
      arrangement: string;
    }>;
    expect(contextRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tenantId: hostTenant, businessId: bizA1 }),
        expect.objectContaining({ tenantId: hostTenant, businessId: bizA2 }),
        expect.objectContaining({ tenantId: modelBTenant, businessId: bizB1 }),
      ]),
    );
    expect(contextRows.find((row) => row.businessId === bizB1)?.arrangement).toBe("model_b");

    const tenantList = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(subBootstrapAdmin, hostTenant))
      .expect(200);
    const tenantNames = (tenantList.body as Array<{ legalName: string }>).map(
      (row) => row.legalName,
    );
    expect(tenantNames).toEqual(
      expect.arrayContaining(["BL04 Host Group Holdings Ltd", "BL04 Independent Tenant Ltd"]),
    );

    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", `Bearer ${jwt(subBootstrapAdmin)}`)
      .expect(403);

    const hostA1Session = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    expect(hostA1Session.body).toMatchObject({
      tenantId: hostTenant,
      operatingBusinessId: bizA1,
      tenantStatus: "active",
    });
    const hostA2Session = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    expect(hostA2Session.body.operatingBusinessId).toBe(bizA2);
    const modelBSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, modelBTenant, bizB1))
      .expect(200);
    expect(modelBSession.body).toMatchObject({
      tenantId: modelBTenant,
      operatingBusinessId: bizB1,
      tenantLegalName: "BL04 Independent Tenant Ltd",
    });
    const crossContextSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizB1))
      .expect(403);
    expect(crossContextSession.body.code).toBe("operating_business_not_authorised");

    const scopedA1 = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    expect((scopedA1.body as Array<{ id: string }>).map((row) => row.id)).toEqual([bizA1]);
    const scopedA2 = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    expect((scopedA2.body as Array<{ id: string }>).map((row) => row.id)).toEqual([bizA2]);

    const grantRes = await request(app.getHttpServer())
      .post("/api/v1/organisation/access-grants")
      .set(authHeaders(subAdmin, hostTenant))
      .send({
        actorUserAccountId: bizAdminA,
        permissionId: accessManagePermissionId,
        scopeType: "business",
        scopeId: bizA1,
      })
      .expect(201);
    bizAdminAGrantId = grantRes.body.id as string;
    expect(bizAdminAGrantId).toBeTruthy();

    const bizAdminContexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(subBizAdminA, hostTenant))
      .expect(200);
    expect(
      (bizAdminContexts.body as Array<{ businessId: string }>).map((row) => row.businessId),
    ).toEqual([bizA1]);

    const tenantPatch = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant")
      .set(authHeaders(subAdmin, hostTenant))
      .send({ legalName: "BL04 Host Group Holdings Ltd (Integrated)" })
      .expect(200);
    expect(tenantPatch.body).toMatchObject({
      legal_name: "BL04 Host Group Holdings Ltd (Integrated)",
      display_time_zone: "Africa/Lagos",
      status: "active",
    });
    await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant")
      .set(authHeaders(subAdmin, hostTenant))
      .send({ legalName: "Bad", status: "suspended" })
      .expect(400);

    const lePatch = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/legal-entities/${leExisting}`)
      .set(authHeaders(subSharedAdmin, hostTenant))
      .send({
        name: "BL04 Existing Legal Entity Ltd (Renamed)",
        registrationNumber: "RC-BL04-EXIST-2",
      })
      .expect(200);
    expect(lePatch.body).toMatchObject({
      name: "BL04 Existing Legal Entity Ltd (Renamed)",
      registration_number: "RC-BL04-EXIST-2",
      jurisdiction: "Nigeria",
    });

    const bizPatch = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .send({
        name: "BL04 Alpha Foods (Renamed)",
        contactEmail: "bl04.alpha.updated@example.test",
        contactPhone: "+2348000000402",
      })
      .expect(200);
    expect(bizPatch.body).toMatchObject({
      name: "BL04 Alpha Foods (Renamed)",
      profile_summary: "Integrated Model A F&B business",
      contact_email: "bl04.alpha.updated@example.test",
      contact_phone: "+2348000000402",
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA2}`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .send({ name: "Sibling Attempt" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/legal-entities/${leExisting}`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .send({ name: "LE Attempt" })
      .expect(403);
    await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant")
      .set(authHeaders(subBizAdminA, hostTenant))
      .send({ legalName: "Tenant Attempt" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subOrdinary, hostTenant, bizA1))
      .send({ name: "Ordinary Attempt" })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subAdmin, hostTenant, bizA2))
      .send({ name: "Wrong Operating Context" })
      .expect(403);
    const crossTenantProfile = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subOutsiderAdmin, hostTenant))
      .send({ name: "Cross Tenant Attempt" })
      .expect(403);
    expect(crossTenantProfile.body.code).toBe("tenant_not_authorised");

    const history = await request(app.getHttpServer())
      .get("/api/v1/organisation/profile-history")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(Array.isArray(history.body)).toBe(true);
    expect((history.body as unknown[]).length).toBeGreaterThanOrEqual(3);
  });

  // ---------------------------------------------------------------------------
  // G6 — CI-03, recruitment, workforce, workflow and commerce integration
  // ---------------------------------------------------------------------------
  it("G6. Integrates CI-03 activity lifecycle, recruitment, workforce, workflow and commerce across businesses", async () => {
    await seedCommerceFixtureForA1();

    // The activated F&B bootstrap administrator already holds business-scope
    // access.manage_grants on A1; appoint the same authority on the Construction
    // business A2 through the access-grant endpoint (tenant-root appointment).
    await request(app.getHttpServer())
      .post("/api/v1/organisation/access-grants")
      .set(authHeaders(subAdmin, hostTenant))
      .send({
        actorUserAccountId: bootstrapAdmin,
        permissionId: accessManagePermissionId,
        scopeType: "business",
        scopeId: bizA2,
      })
      .expect(201);

    // Business-scope grant administrator assigns integrated workflow, recruitment
    // and workforce permissions at each business.
    await request(app.getHttpServer())
      .post("/api/v1/organisation/permission-grants")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .send({
        actorUserAccountId: initiator,
        permissionCodes: ["workflow.read", "workflow.submit"],
        scopeType: "business",
        scopeId: bizA1,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post("/api/v1/organisation/permission-grants")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .send({
        actorUserAccountId: reviewer,
        permissionCodes: [
          "workflow.read",
          "workflow.approve",
          "recruitment.read",
          "recruitment.manage",
        ],
        scopeType: "business",
        scopeId: bizA1,
      })
      .expect(201);
    for (const businessId of [bizA1, bizA2]) {
      await request(app.getHttpServer())
        .post("/api/v1/organisation/permission-grants")
        .set(authHeaders(subBootstrapAdmin, hostTenant, businessId))
        .send({
          actorUserAccountId: ordinary,
          permissionCodes: [
            "workforce.read",
            "workforce.manage_structure",
            "workforce.manage_employment",
          ],
          scopeType: "business",
          scopeId: businessId,
        })
        .expect(201);
    }

    // CI-03: withdraw/reactivate Construction activity on A2
    const actRow = await admin.query<{ id: string }>(
      `SELECT id::text AS id FROM industry_module_activations
        WHERE tenant_id = $1::uuid AND module_code = 'construction'
          AND scope_type = 'business' AND scope_id = $2::uuid AND status = 'active'
        LIMIT 1`,
      [hostTenant, bizA2],
    );
    activationA2Id = actRow.rows[0]!.id;

    const beforeWithdraw = await runAsApp(
      hostTenant,
      bootstrapAdmin,
      "SELECT bomi.current_actor_holds_construction_permission('construction.read','business',$1::uuid) AS ok",
      [bizA2],
    );
    expect(beforeWithdraw.rows[0]?.ok).toBe(true);
    const beforeDir = await request(app.getHttpServer())
      .get(
        `/api/v1/organisation/directory/effective-permissions?actorUserAccountId=${bootstrapAdmin}&scopeType=business&scopeId=${bizA2}`,
      )
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect((beforeDir.body as Array<{ code: string }>).some((row) => row.code === "construction.read")).toBe(true);

    const withdraw = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-activations/${activationA2Id}`)
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .send({ status: "withdrawn" })
      .expect(200);
    expect(withdraw.body).toMatchObject({
      id: activationA2Id,
      status: "withdrawn",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: bootstrapAdmin,
    });
    const repeatWithdraw = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-activations/${activationA2Id}`)
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .send({ status: "withdrawn" })
      .expect(200);
    expect(repeatWithdraw.body.alreadyApplied).toBe(true);

    const grantsRemain = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM construction_permission_grants
        WHERE tenant_id = $1::uuid AND actor_user_account_id = $2::uuid
          AND scope_type = 'business' AND scope_id = $3::uuid AND status = 'active'`,
      [hostTenant, bootstrapAdmin, bizA2],
    );
    expect(grantsRemain.rows[0]?.count).toBeGreaterThan(0);
    const afterWithdraw = await runAsApp(
      hostTenant,
      bootstrapAdmin,
      "SELECT bomi.current_actor_holds_construction_permission('construction.read','business',$1::uuid) AS ok",
      [bizA2],
    );
    expect(afterWithdraw.rows[0]?.ok).toBe(false);
    const newGrantDuringWithdraw = await request(app.getHttpServer())
      .post("/api/v1/organisation/permission-grants")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .send({
        actorUserAccountId: ordinary,
        permissionCodes: ["construction.read"],
        scopeType: "business",
        scopeId: bizA2,
      })
      .expect(400);
    expect(newGrantDuringWithdraw.body.code).toBe("permission_not_eligible");

    const reactivateActivity = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-activations/${activationA2Id}`)
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .send({ status: "active" })
      .expect(200);
    expect(reactivateActivity.body).toMatchObject({
      id: activationA2Id,
      status: "active",
      previousStatus: "withdrawn",
      alreadyApplied: false,
    });
    const afterReactivate = await runAsApp(
      hostTenant,
      bootstrapAdmin,
      "SELECT bomi.current_actor_holds_construction_permission('construction.read','business',$1::uuid) AS ok",
      [bizA2],
    );
    expect(afterReactivate.rows[0]?.ok).toBe(true);

    // Workforce integration and operating-business scoping
    const deptA1 = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set(authHeaders(subOrdinary, hostTenant, bizA1))
      .send({ name: "BL04 Alpha Kitchen", scopeType: "business", scopeId: bizA1 })
      .expect(201);
    departmentA1Id = deptA1.body.id as string;
    const deptA2 = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set(authHeaders(subOrdinary, hostTenant, bizA2))
      .send({ name: "BL04 Beta Build", scopeType: "business", scopeId: bizA2 })
      .expect(201);
    departmentA2Id = deptA2.body.id as string;
    const member = await request(app.getHttpServer())
      .post("/api/v1/workforce/members")
      .set(authHeaders(subOrdinary, hostTenant, bizA1))
      .send({
        legalName: "BL04 Alpha Worker",
        status: "active",
        scopeType: "business",
        scopeId: bizA1,
      })
      .expect(201);
    memberA1Id = member.body.id as string;
    await request(app.getHttpServer())
      .post("/api/v1/workforce/employments")
      .set(authHeaders(subOrdinary, hostTenant, bizA1))
      .send({
        workforceMemberId: memberA1Id,
        status: "active",
        scopeType: "business",
        scopeId: bizA1,
      })
      .expect(201);

    const deptsA1 = await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    const deptIdsA1 = (deptsA1.body as Array<{ id: string }>).map((row) => row.id);
    expect(deptIdsA1).toContain(departmentA1Id);
    expect(deptIdsA1).not.toContain(departmentA2Id);
    const deptsA2 = await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    const deptIdsA2 = (deptsA2.body as Array<{ id: string }>).map((row) => row.id);
    expect(deptIdsA2).toContain(departmentA2Id);
    expect(deptIdsA2).not.toContain(departmentA1Id);
    const membersA1 = await request(app.getHttpServer())
      .get("/api/v1/workforce/members")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    expect((membersA1.body as Array<{ id: string }>).map((row) => row.id)).toContain(memberA1Id);
    const membersA2 = await request(app.getHttpServer())
      .get("/api/v1/workforce/members")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    expect((membersA2.body as Array<{ id: string }>).map((row) => row.id)).not.toContain(memberA1Id);

    // Workflow integration and operating-business scoping
    const wfTask = await request(app.getHttpServer())
      .post("/api/v1/workflow/tasks")
      .set(authHeaders(subInitiator, hostTenant, bizA1))
      .send({ title: "BL04 Alpha Workflow Approval", scopeType: "business", scopeId: bizA1 })
      .expect(201);
    expect(wfTask.body.ok).toBe(true);
    const taskRow = await admin.query<{ id: string }>(
      `SELECT id::text AS id FROM workflow_tasks
        WHERE tenant_id = $1::uuid AND title = 'BL04 Alpha Workflow Approval'
          AND scope_type = 'business' AND scope_id = $2::uuid`,
      [hostTenant, bizA1],
    );
    const taskId = taskRow.rows[0]!.id;
    await request(app.getHttpServer())
      .post(`/api/v1/workflow/tasks/${taskId}/decisions`)
      .set(authHeaders(subInitiator, hostTenant, bizA1))
      .send({ decision: "approved", scopeType: "business", scopeId: bizA1 })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/workflow/tasks/${taskId}/decisions`)
      .set(authHeaders(subReviewer, hostTenant, bizA1))
      .send({ decision: "approved", scopeType: "business", scopeId: bizA1 })
      .expect(201);
    const task = await request(app.getHttpServer())
      .get(`/api/v1/workflow/tasks/${taskId}`)
      .set(authHeaders(subInitiator, hostTenant, bizA1))
      .expect(200);
    expect(task.body.status).toBe("approved");
    const wfA1 = await request(app.getHttpServer())
      .get("/api/v1/workflow/tasks")
      .set(authHeaders(subInitiator, hostTenant, bizA1))
      .expect(200);
    expect((wfA1.body as Array<{ id: string }>).map((row) => row.id)).toContain(taskId);
    const wfA2 = await request(app.getHttpServer())
      .get("/api/v1/workflow/tasks")
      .set(authHeaders(subInitiator, hostTenant, bizA2))
      .expect(200);
    expect((wfA2.body as Array<{ id: string }>).map((row) => row.id)).not.toContain(taskId);

    // Recruitment integration via API + public ingress
    const openingRes = await request(app.getHttpServer())
      .post("/api/v1/recruitment/openings")
      .set(authHeaders(subReviewer, hostTenant, bizA1))
      .send({
        businessId: bizA1,
        storefrontId,
        slug: openingSlug,
        title: "BL04 Integrated Role",
        departmentLabel: "Operations",
        summary: "BL04 integrated recruitment fixture.",
        openingsCount: 1,
      })
      .expect(201);
    openingId = openingRes.body.id as string;
    await request(app.getHttpServer())
      .patch(`/api/v1/recruitment/openings/${openingId}`)
      .set(authHeaders(subReviewer, hostTenant, bizA1))
      .send({ status: "published" })
      .expect(200);

    const recStatus = await storefrontReq("GET", "/api/v1/storefront/recruitment/status").expect(
      200,
    );
    expect(recStatus.body.intakeEnabled).toBe(true);
    expect(recStatus.body.publishedCount).toBeGreaterThanOrEqual(1);
    const recOpenings = await storefrontReq(
      "GET",
      "/api/v1/storefront/recruitment/openings",
    ).expect(200);
    expect((recOpenings.body as Array<{ slug: string }>).map((row) => row.slug)).toContain(
      openingSlug,
    );
    await storefrontReq(
      "GET",
      `/api/v1/storefront/recruitment/openings/${openingSlug}`,
    ).expect(200);

    const noticeVersion = String(recStatus.body.privacyNoticeVersion ?? "1.0");
    const application = await storefrontReq("POST", "/api/v1/storefront/recruitment/applications", {
      idempotencyKey: "bl04-e2e-apply-0001",
      body: {
        openingSlug,
        fullName: "BL04 Integrated Candidate",
        email: "bl04.candidate@example.test",
        phone: "08000000000",
        location: "Okposi",
        experience: "1-2 years",
        availability: "Immediately",
        message: "BL04 integrated recruitment application verification message.",
        consent: true,
        privacyNoticeVersion: noticeVersion,
      },
    }).expect(201);
    applicationReference = application.body.reference as string;
    expect(applicationReference).toMatch(/^APP-[A-F0-9]{10,16}$/);

    const applicationsA1 = await request(app.getHttpServer())
      .get(`/api/v1/recruitment/applications?businessId=${bizA1}`)
      .set(authHeaders(subReviewer, hostTenant, bizA1))
      .expect(200);
    expect(
      (applicationsA1.body as Array<{ public_reference?: string }>).some(
        (row) => row.public_reference === applicationReference,
      ),
    ).toBe(true);
    await request(app.getHttpServer())
      .get(`/api/v1/recruitment/applications?businessId=${bizA2}`)
      .set(authHeaders(subReviewer, hostTenant, bizA2))
      .expect(403);

    // Commerce integration via signed public storefront
    const catalogue = await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(200);
    expect(
      (catalogue.body.products as Array<{ slug: string }>).some(
        (row) => row.slug === "bl04-e2e-product",
      ),
    ).toBe(true);
    const product = await storefrontReq(
      "GET",
      "/api/v1/storefront/catalogue/bl04-e2e-product",
    ).expect(200);
    expect(product.body.slug).toBe("bl04-e2e-product");
    await storefrontReq("GET", "/api/v1/storefront/policies").expect(200);
    await storefrontReq("GET", "/api/v1/storefront/site-content").expect(200);
  });

  // ---------------------------------------------------------------------------
  // G3 — Business lifecycle, sibling continuity and terminal archive
  // ---------------------------------------------------------------------------
  it("G3.1 Suspends/reactivates A1 while sibling A2 stays operational, gates public surfaces, then archives dedicated A2 terminally", async () => {
    const previewSuspend = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subSharedAdmin, hostTenant))
      .expect(200);
    expect(previewSuspend.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "suspended",
      transitionAllowed: true,
      willLeaveZeroActiveBusinesses: false,
      counts: { activeBusinessesTotal: 2, activeBusinessesRemainingAfter: 1 },
    });

    const suspendA1 = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}/status`)
      .set(authHeaders(subSharedAdmin, hostTenant))
      .send({ status: "suspended", reason: "BL04 sibling continuity suspension" })
      .expect(200);
    expect(suspendA1.body).toMatchObject({
      id: bizA1,
      status: "suspended",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: sharedAdmin,
    });
    const auditCountBeforeRepeat = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'business_lifecycle_status_changed' AND object_id = $2::uuid`,
      [hostTenant, bizA1],
    );
    const repeatSuspend = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}/status`)
      .set(authHeaders(subSharedAdmin, hostTenant))
      .send({ status: "suspended", reason: "BL04 idempotent repeat" })
      .expect(200);
    expect(repeatSuspend.body.alreadyApplied).toBe(true);
    const auditCountAfterRepeat = await admin.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'business_lifecycle_status_changed' AND object_id = $2::uuid`,
      [hostTenant, bizA1],
    );
    expect(auditCountAfterRepeat.rows[0]?.count).toBe(auditCountBeforeRepeat.rows[0]?.count);

    const preserved = await admin.query<{
      a1: string;
      a2: string;
      tenant: string;
      publication_state: string;
      opening_status: string;
    }>(
      `SELECT b1.status AS a1, b2.status AS a2, t.status AS tenant,
              s.publication_state, o.status AS opening_status
         FROM businesses b1
         JOIN businesses b2 ON b2.id = $2::uuid
         JOIN tenants t ON t.id = b1.tenant_id
         JOIN commerce_storefronts s ON s.id = $3::uuid
         JOIN recruitment_openings o ON o.id = $4::uuid
        WHERE b1.id = $1::uuid`,
      [bizA1, bizA2, storefrontId, openingId],
    );
    expect(preserved.rows[0]).toEqual({
      a1: "suspended",
      a2: "active",
      tenant: "active",
      publication_state: "published",
      opening_status: "published",
    });

    const contexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(subBootstrapAdmin, hostTenant))
      .expect(200);
    const contextIds = (contexts.body as Array<{ businessId: string }>).map(
      (row) => row.businessId,
    );
    expect(contextIds).toContain(bizA2);
    expect(contextIds).not.toContain(bizA1);
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(403);

    const blockedPaths: Array<{
      method: "GET" | "POST";
      path: string;
      body?: unknown;
      idempotencyKey?: string;
    }> = [
      { method: "GET", path: "/api/v1/storefront/catalogue" },
      { method: "GET", path: "/api/v1/storefront/catalogue/bl04-e2e-product" },
      { method: "GET", path: "/api/v1/storefront/policies" },
      { method: "GET", path: "/api/v1/storefront/site-content" },
      { method: "GET", path: "/api/v1/storefront/recruitment/status" },
      { method: "GET", path: "/api/v1/storefront/recruitment/openings" },
      { method: "GET", path: `/api/v1/storefront/recruitment/openings/${openingSlug}` },
      {
        method: "POST",
        path: "/api/v1/storefront/recruitment/applications",
        idempotencyKey: "bl04-e2e-suspended-apply-0001",
        body: {
          openingSlug,
          fullName: "BL04 Blocked Candidate",
          email: "bl04.blocked@example.test",
          phone: "08000000000",
          location: "Okposi",
          experience: "1-2 years",
          availability: "Immediately",
          message: "BL04 integrated suspended intake verification message.",
          consent: true,
          privacyNoticeVersion: "1.0",
        },
      },
    ];
    for (const probe of blockedPaths) {
      const res = await storefrontReq(probe.method, probe.path, {
        body: probe.body,
        idempotencyKey: probe.idempotencyKey,
      });
      expect({ path: probe.path, status: res.status, code: res.body?.code }).toEqual({
        path: probe.path,
        status: 404,
        code: "storefront_unavailable",
      });
    }

    // Sibling A2 remains operationally accessible.
    await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA2}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    const siblingDepartments = await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA2))
      .expect(200);
    expect(
      (siblingDepartments.body as Array<{ id: string }>).map((row) => row.id),
    ).toContain(departmentA2Id);

    const reactivateA1 = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}/status`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "active", reason: "BL04 sibling reactivation" })
      .expect(200);
    expect(reactivateA1.body).toMatchObject({
      status: "active",
      previousStatus: "suspended",
      alreadyApplied: false,
    });
    const restoredCatalogue = await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(
      200,
    );
    expect(
      (restoredCatalogue.body.products as Array<{ slug: string }>).some(
        (row) => row.slug === "bl04-e2e-product",
      ),
    ).toBe(true);
    await storefrontReq(
      "GET",
      `/api/v1/storefront/recruitment/openings/${openingSlug}`,
    ).expect(200);

    // Dedicated disposable business A2 terminal archive
    const archivePreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA2}/lifecycle-preview?targetStatus=archived`)
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(archivePreview.body).toMatchObject({
      currentStatus: "active",
      targetStatus: "archived",
      transitionAllowed: true,
      isTerminalTarget: true,
      willLeaveZeroActiveBusinesses: false,
      counts: { activeBusinessesTotal: 2, activeBusinessesRemainingAfter: 1 },
    });
    const archive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA2}/status`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "archived", reason: "BL04 dedicated disposable terminal archive" })
      .expect(200);
    expect(archive.body).toMatchObject({
      id: bizA2,
      status: "archived",
      previousStatus: "active",
      alreadyApplied: false,
    });
    const terminalActive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA2}/status`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "active" })
      .expect(409);
    expect(terminalActive.body.code).toBe("business_archived_terminal");
    const terminalSuspended = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA2}/status`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "suspended" })
      .expect(409);
    expect(terminalSuspended.body.code).toBe("business_archived_terminal");
    const repeatArchive = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA2}/status`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "archived" })
      .expect(200);
    expect(repeatArchive.body.alreadyApplied).toBe(true);

    const statuses = await admin.query<{ id: string; status: string }>(
      "SELECT id, status FROM businesses WHERE id = ANY($1::uuid[])",
      [[bizA1, bizA2]],
    );
    expect(statuses.rows).toHaveLength(2);
    expect(statuses.rows).toEqual(
      expect.arrayContaining([
        { id: bizA1, status: "active" },
        { id: bizA2, status: "archived" },
      ]),
    );
    await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(200);
  });

  // ---------------------------------------------------------------------------
  // G3 — Tenant lifecycle, recovery, and independent tenant isolation
  // ---------------------------------------------------------------------------
  it("G3.2 Suspends/reactivates host tenant while Model B stays operational, and suspends/reactivates Model B independently", async () => {
    const preview = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(preview.body).toMatchObject({
      tenantId: hostTenant,
      currentStatus: "active",
      targetStatus: "suspended",
      transitionAllowed: true,
      counts: {
        activeBusinesses: 1,
        archivedBusinesses: 1,
        activeMemberships: 7,
        publishedStorefronts: 1,
        publishedRecruitmentOpenings: 1,
      },
    });
    expect((preview.body.warnings as string[]).join(" ")).toMatch(/blocks all ordinary API/i);
    expect((preview.body.warnings as string[]).join(" ")).toMatch(/non-destructive/i);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(403);

    const suspendHost = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "suspended", reason: "BL04 host tenant suspension" })
      .expect(200);
    expect(suspendHost.body).toMatchObject({
      id: hostTenant,
      status: "suspended",
      previousStatus: "active",
      alreadyApplied: false,
      actorUserAccountId: adminUser,
    });
    const hostState = await admin.query<{
      host: string;
      model_b: string;
      a1: string;
      a2: string;
      publication_state: string;
      opening_status: string;
    }>(
      `SELECT h.status AS host, m.status AS model_b, b1.status AS a1, b2.status AS a2,
              s.publication_state, o.status AS opening_status
         FROM tenants h
         JOIN tenants m ON m.id = $2::uuid
         JOIN businesses b1 ON b1.id = $3::uuid
         JOIN businesses b2 ON b2.id = $4::uuid
         JOIN commerce_storefronts s ON s.id = $5::uuid
         JOIN recruitment_openings o ON o.id = $6::uuid
        WHERE h.id = $1::uuid`,
      [hostTenant, modelBTenant, bizA1, bizA2, storefrontId, openingId],
    );
    expect(hostState.rows[0]).toEqual({
      host: "suspended",
      model_b: "active",
      a1: "active",
      a2: "archived",
      publication_state: "published",
      opening_status: "published",
    });

    const adminSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(adminSession.body).toMatchObject({
      tenantStatus: "suspended",
      canRecoverSuspendedTenant: true,
      operatingBusinessId: null,
      displayName: null,
    });
    const ordinarySession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(200);
    expect(ordinarySession.body).toMatchObject({
      tenantStatus: "suspended",
      canRecoverSuspendedTenant: false,
    });
    const adminTenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(adminTenants.body).toEqual([
      { tenantId: hostTenant, legalName: "BL04 Host Group Holdings Ltd (Integrated)" },
    ]);
    const ordinaryTenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(200);
    expect(ordinaryTenants.body).toEqual([]);

    const ordinaryRoute = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(403);
    expect(ordinaryRoute.body.code).toBe("tenant_suspended");
    const adminRoute = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(403);
    expect(adminRoute.body.code).toBe("tenant_suspended");
    const adminBizPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subAdmin, hostTenant))
      .expect(403);
    expect(adminBizPreview.body.code).toBe("tenant_suspended");
    const adminTenantRead = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(adminTenantRead.body.status).toBe("suspended");
    const ordinaryTenantRead = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant")
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(403);
    expect(ordinaryTenantRead.body.code).toBe("tenant_suspended");
    const recoveryPreview = await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=active")
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    expect(recoveryPreview.body).toMatchObject({
      currentStatus: "suspended",
      targetStatus: "active",
      transitionAllowed: true,
    });

    const blockedPaths: Array<{
      method: "GET" | "POST";
      path: string;
      body?: unknown;
      idempotencyKey?: string;
    }> = [
      { method: "GET", path: "/api/v1/storefront/catalogue" },
      { method: "GET", path: "/api/v1/storefront/policies" },
      { method: "GET", path: "/api/v1/storefront/site-content" },
      { method: "GET", path: "/api/v1/storefront/recruitment/status" },
      { method: "GET", path: "/api/v1/storefront/recruitment/openings" },
      {
        method: "POST",
        path: "/api/v1/storefront/recruitment/applications",
        idempotencyKey: "bl04-e2e-tenant-suspended-apply-0001",
        body: {
          openingSlug,
          fullName: "BL04 Tenant Blocked Candidate",
          email: "bl04.tenant.blocked@example.test",
          phone: "08000000000",
          location: "Okposi",
          experience: "1-2 years",
          availability: "Immediately",
          message: "BL04 integrated tenant suspended intake verification message.",
          consent: true,
          privacyNoticeVersion: "1.0",
        },
      },
    ];
    for (const probe of blockedPaths) {
      const res = await storefrontReq(probe.method, probe.path, {
        body: probe.body,
        idempotencyKey: probe.idempotencyKey,
      });
      expect({ path: probe.path, status: res.status, code: res.body?.code }).toEqual({
        path: probe.path,
        status: 404,
        code: "storefront_unavailable",
      });
    }

    // Model B independent tenant stays operational while host tenant is suspended.
    const modelBSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, modelBTenant, bizB1))
      .expect(200);
    expect(modelBSession.body).toMatchObject({
      tenantId: modelBTenant,
      tenantStatus: "active",
      operatingBusinessId: bizB1,
    });
    const modelBBusinesses = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(authHeaders(subBootstrapAdmin, modelBTenant, bizB1))
      .expect(200);
    expect((modelBBusinesses.body as Array<{ id: string }>).map((row) => row.id)).toEqual([bizB1]);
    const bootstrapContextsWhileHostSuspended = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(subBootstrapAdmin, hostTenant))
      .expect(200);
    expect(
      (bootstrapContextsWhileHostSuspended.body as Array<{ tenantId: string; businessId: string }>).map(
        (row) => `${row.tenantId}:${row.businessId}`,
      ),
    ).toEqual([`${modelBTenant}:${bizB1}`]);

    const bizAdminReactivationDenied = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subBizAdminA, hostTenant))
      .send({ status: "active" })
      .expect(403);
    expect(bizAdminReactivationDenied.body.code).toBe("permission_denied");
    const ordinaryReactivationDenied = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subOrdinary, hostTenant))
      .send({ status: "active" })
      .expect(403);
    expect(ordinaryReactivationDenied.body.code).toBe("permission_denied");

    const reactivateHost = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "active", reason: "BL04 host tenant recovery" })
      .expect(200);
    expect(reactivateHost.body).toMatchObject({
      id: hostTenant,
      status: "active",
      previousStatus: "suspended",
      alreadyApplied: false,
    });
    const restoredSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    expect(restoredSession.body).toMatchObject({
      tenantStatus: "active",
      operatingBusinessId: bizA1,
    });
    await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(200);
    await storefrontReq(
      "GET",
      `/api/v1/storefront/recruitment/openings/${openingSlug}`,
    ).expect(200);

    // Model B tenant suspension/recovery with host tenant unaffected.
    const suspendModelB = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subInitiator, modelBTenant))
      .send({ status: "suspended", reason: "BL04 independent tenant suspension" })
      .expect(200);
    expect(suspendModelB.body).toMatchObject({
      id: modelBTenant,
      status: "suspended",
      previousStatus: "active",
    });
    const modelBSuspendedSession = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, modelBTenant, bizB1))
      .expect(200);
    expect(modelBSuspendedSession.body).toMatchObject({
      tenantStatus: "suspended",
      canRecoverSuspendedTenant: true,
      operatingBusinessId: null,
    });
    const reviewerReactivateModelB = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subReviewer, modelBTenant))
      .send({ status: "active" })
      .expect(403);
    expect(reviewerReactivateModelB.body.code).toBe("permission_denied");
    const hostStillActive = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, hostTenant, bizA1))
      .expect(200);
    expect(hostStillActive.body.tenantStatus).toBe("active");
    await storefrontReq("GET", "/api/v1/storefront/catalogue").expect(200);

    const reactivateModelB = await request(app.getHttpServer())
      .patch("/api/v1/organisation/tenant/status")
      .set(authHeaders(subInitiator, modelBTenant))
      .send({ status: "active", reason: "BL04 independent tenant recovery" })
      .expect(200);
    expect(reactivateModelB.body).toMatchObject({
      id: modelBTenant,
      status: "active",
      previousStatus: "suspended",
    });
    const modelBActiveAgain = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set(authHeaders(subBootstrapAdmin, modelBTenant, bizB1))
      .expect(200);
    expect(modelBActiveAgain.body).toMatchObject({
      tenantStatus: "active",
      operatingBusinessId: bizB1,
    });
  });

  // ---------------------------------------------------------------------------
  // G4 + G5 — Authority, revocation, RLS/isolation, audit integrity
  // ---------------------------------------------------------------------------
  it("G4/G5. Enforces tenant-root authority, immediate revoked-grant denial, RLS/isolation and audit integrity", async () => {
    const bizAdminPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .expect(403);
    expect(bizAdminPreview.body.code).toBe("permission_denied");
    const bizAdminTransition = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}/status`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .send({ status: "suspended" })
      .expect(403);
    expect(bizAdminTransition.body.code).toBe("permission_denied");
    const ordinaryPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subOrdinary, hostTenant))
      .expect(403);
    expect(ordinaryPreview.body.code).toBe("permission_denied");
    await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .expect(401);
    const outsiderPreview = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subOutsiderAdmin, hostTenant))
      .expect(403);
    expect(outsiderPreview.body.code).toBe("tenant_not_authorised");
    await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subAdmin, hostTenant))
      .expect(200);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended")
      .set(authHeaders(subSharedAdmin, hostTenant))
      .expect(200);

    const revoke = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/access-grants/${bizAdminAGrantId}`)
      .set(authHeaders(subAdmin, hostTenant))
      .send({ status: "revoked" })
      .expect(200);
    expect(revoke.body).toMatchObject({ id: bizAdminAGrantId, status: "revoked" });
    const revokedProfile = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subBizAdminA, hostTenant, bizA1))
      .send({ name: "Revoked Grant Attempt" })
      .expect(403);
    expect(revokedProfile.body.code).toBe("operating_business_not_authorised");
    const revokedProfileNoContext = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/businesses/${bizA1}`)
      .set(authHeaders(subBizAdminA, hostTenant))
      .send({ name: "Revoked Grant No Context Attempt" })
      .expect(403);
    expect(revokedProfileNoContext.body.code).toBe("permission_denied");
    const revokedLifecycle = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=suspended`)
      .set(authHeaders(subBizAdminA, hostTenant))
      .expect(403);
    expect(revokedLifecycle.body.code).toBe("permission_denied");
    const bizAdminContextsAfterRevoke = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(subBizAdminA, hostTenant))
      .expect(200);
    expect(bizAdminContextsAfterRevoke.body).toEqual([]);

    // Cross-tenant isolation checks
    const hostAdminModelB = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB1}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(subAdmin, modelBTenant))
      .expect(403);
    expect(hostAdminModelB.body.code).toBe("tenant_not_authorised");
    const hostAdminModelBBiz = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizB1}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(subAdmin, hostTenant))
      .expect(404);
    expect(hostAdminModelBBiz.body.code).toBe("business_not_found");
    const outsiderHost = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${bizA1}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(subOutsiderAdmin, hostTenant))
      .expect(403);
    expect(outsiderHost.body.code).toBe("tenant_not_authorised");
    const hostAdminTenant2 = await request(app.getHttpServer())
      .get(`/api/v1/organisation/businesses/${biz2}/lifecycle-preview?targetStatus=active`)
      .set(authHeaders(subAdmin, tenant2))
      .expect(403);
    expect(hostAdminTenant2.body.code).toBe("tenant_not_authorised");

    // FORCE RLS and direct bomi_app SQL isolation
    const rls = await admin.query<{ relname: string; ok: boolean }>(
      `SELECT c.relname, (c.relrowsecurity AND c.relforcerowsecurity) AS ok
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])
        ORDER BY c.relname`,
      [
        [
          "businesses",
          "tenants",
          "legal_entities",
          "brands",
          "branches",
          "locations",
          "commerce_storefronts",
          "recruitment_openings",
          "recruitment_applications",
          "workflow_tasks",
          "audit_events",
        ],
      ],
    );
    expect(rls.rows).toHaveLength(11);
    expect(rls.rows.every((row) => row.ok)).toBe(true);

    await expectSqlCode(
      () =>
        runAsApp(
          hostTenant,
          adminUser,
          "UPDATE businesses SET status = 'suspended' WHERE id = $1::uuid",
          [bizA1],
        ),
      "42501",
    );
    await expectSqlCode(
      () =>
        runAsApp(
          hostTenant,
          adminUser,
          "UPDATE tenants SET status = 'suspended' WHERE id = $1::uuid",
          [hostTenant],
        ),
      "42501",
    );
    const crossTenantRead = await runAsApp(
      hostTenant,
      ordinary,
      "SELECT count(*)::int AS count FROM businesses WHERE id = $1::uuid",
      [bizB1],
    );
    expect(crossTenantRead.rows[0]?.count).toBe(0);
    const modelBTenantRead = await runAsApp(
      modelBTenant,
      initiator,
      "SELECT count(*)::int AS count FROM businesses",
    );
    expect(modelBTenantRead.rows[0]?.count).toBe(1);

    // Audit integrity: profile, activity and lifecycle audit rows
    const tenantProfileAudit = await admin.query<{ actor: string; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id AS actor, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND object_type = 'tenants' AND object_id = $1::uuid
          AND action = 'update' AND payload -> 'changed_fields' ? 'legal_name'
        ORDER BY occurred_at DESC LIMIT 1`,
      [hostTenant],
    );
    expect(tenantProfileAudit.rows[0]?.actor).toBe(adminUser);
    expect(tenantProfileAudit.rows[0]?.payload?.previous_values).toBeTruthy();

    const leProfileAudit = await admin.query<{ actor: string; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id AS actor, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND object_type = 'legal_entities' AND object_id = $2::uuid
          AND action = 'update' AND payload -> 'changed_fields' ? 'name'
        ORDER BY occurred_at DESC LIMIT 1`,
      [hostTenant, leExisting],
    );
    expect(leProfileAudit.rows[0]?.actor).toBe(sharedAdmin);

    const businessProfileAudit = await admin.query<{ actor: string; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id AS actor, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND object_type = 'businesses' AND object_id = $2::uuid
          AND action = 'update' AND payload -> 'changed_fields' ? 'contact_email'
        ORDER BY occurred_at DESC LIMIT 1`,
      [hostTenant, bizA1],
    );
    expect(businessProfileAudit.rows[0]?.actor).toBe(bizAdminA);

    const activityAudit = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'update' AND object_id = $2::uuid
          AND payload ->> 'status' = 'withdrawn'
        ORDER BY occurred_at DESC LIMIT 1`,
      [hostTenant, activationA2Id],
    );
    expect(activityAudit.rows[0]?.payload?.previous_status).toBe("active");

    const businessLifecycleAudit = await admin.query<{
      action: string;
      actor: string;
      payload: Record<string, unknown>;
      object_id: string;
    }>(
      `SELECT action, actor_user_account_id AS actor, payload, object_id::text
         FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'business_lifecycle_status_changed'
        ORDER BY occurred_at, id`,
      [hostTenant],
    );
    const a1Lifecycle = businessLifecycleAudit.rows.filter((row) => row.object_id === bizA1);
    expect(a1Lifecycle).toHaveLength(2);
    expect(
      a1Lifecycle.find((row) => row.payload?.previous_status === "active"),
    ).toMatchObject({
      actor: sharedAdmin,
      payload: { previous_status: "active", status: "suspended" },
    });
    expect(
      a1Lifecycle.find((row) => row.payload?.previous_status === "suspended"),
    ).toMatchObject({
      actor: adminUser,
      payload: { previous_status: "suspended", status: "active" },
    });
    const a2Lifecycle = businessLifecycleAudit.rows.filter((row) => row.object_id === bizA2);
    expect(a2Lifecycle).toHaveLength(1);
    expect(a2Lifecycle[0]).toMatchObject({
      actor: adminUser,
      payload: { previous_status: "active", status: "archived" },
    });

    const hostTenantLifecycle = await admin.query<{ actor: string; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id AS actor, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'tenant_lifecycle_status_changed'
          AND object_id = $1::uuid
        ORDER BY occurred_at, id`,
      [hostTenant],
    );
    expect(hostTenantLifecycle.rows).toHaveLength(2);
    expect(
      hostTenantLifecycle.rows.find((row) => row.payload?.previous_status === "active"),
    ).toMatchObject({
      actor: adminUser,
      payload: { previous_status: "active", status: "suspended" },
    });
    expect(
      hostTenantLifecycle.rows.find((row) => row.payload?.previous_status === "suspended"),
    ).toMatchObject({
      actor: adminUser,
      payload: { previous_status: "suspended", status: "active" },
    });
    const modelBTenantLifecycle = await admin.query<{ actor: string; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id AS actor, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'tenant_lifecycle_status_changed'
          AND object_id = $1::uuid
        ORDER BY occurred_at, id`,
      [modelBTenant],
    );
    expect(modelBTenantLifecycle.rows).toHaveLength(2);
    expect(
      modelBTenantLifecycle.rows.find((row) => row.payload?.previous_status === "active")?.actor,
    ).toBe(initiator);
    expect(
      modelBTenantLifecycle.rows.find((row) => row.payload?.previous_status === "suspended")?.actor,
    ).toBe(initiator);

    const auditIsolation = await admin.query<{ host_count: number; modelb_count: number }>(
      `SELECT
         (SELECT count(*)::int FROM audit_events WHERE tenant_id = $1::uuid) AS host_count,
         (SELECT count(*)::int FROM audit_events WHERE tenant_id = $2::uuid) AS modelb_count`,
      [hostTenant, modelBTenant],
    );
    expect(auditIsolation.rows[0]?.host_count).toBeGreaterThan(0);
    expect(auditIsolation.rows[0]?.modelb_count).toBeGreaterThan(0);
  });
});
