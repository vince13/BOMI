import { createHmac, randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import pg from "pg";
import request from "supertest";
import { createServer } from "../src/main";
import { canonicalRequest, signRequest } from "../src/infrastructure/storefront/credential-crypto";

jest.setTimeout(180_000);

const connectionString = process.env.BOMI_STOREFRONT_TEST_URL;
const appConnectionString = process.env.BOMI_STOREFRONT_TEST_APP_URL ?? connectionString;
const keyConfigured = Boolean(process.env.STOREFRONT_CREDENTIAL_KEY?.trim());
const describeAcceptance = connectionString && keyConfigured ? describe : describe.skip;

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_ACCOUNT_A = "11111111-1111-4111-8111-111111111111";
const USER_ACCOUNT_B = "22222222-2222-4222-8222-222222222222";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const BUSINESS_B = "b2000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const SUBJECT_A = "44444444-4444-4444-8444-444444444444";
const SUBJECT_B = "55555555-5555-4555-8555-555555555555";
const JWT_SECRET = "storefront-acceptance-jwt-secret";
const JWT_ISSUER = "https://project-ref.supabase.co/auth/v1";
const JWT_AUDIENCE = "authenticated";
const CLIENT_IP = "198.51.100.10";
const RATE_LIMIT_IP = "198.51.100.99";
const STAMP = Date.now().toString(36);
const EVIDENCE_BUCKET = "bomi-evidence-acceptance";

interface Credential {
  id: string;
  keyPrefix: string;
  secret: string;
}

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: JWT_ISSUER, aud: JWT_AUDIENCE, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

function signedHeaders(
  credential: Credential,
  method: "GET" | "POST",
  path: string,
  body: unknown,
  options: { nonce?: string; timestamp?: string; ip?: string } = {},
) {
  const timestamp = options.timestamp ?? String(Math.floor(Date.now() / 1000));
  const nonce = options.nonce ?? randomBytes(16).toString("hex");
  const canonical = canonicalRequest({
    method,
    path,
    timestamp,
    nonce,
    body: body ?? null,
  });
  return {
    "x-storefront-key": credential.keyPrefix,
    "x-storefront-timestamp": timestamp,
    "x-storefront-nonce": nonce,
    "x-storefront-signature": signRequest(credential.secret, canonical),
    "x-forwarded-for": options.ip ?? CLIENT_IP,
  };
}

function nextMondayAtTen(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  const day = date.toISOString().slice(0, 10);
  return `${day}T10:00:00+01:00`;
}

describeAcceptance(
  "storefront commerce acceptance review over HTTP (disposable PostgreSQL)",
  () => {
    let app: INestApplication;
    let admin: pg.Client;
    const oldEnv = { ...process.env };

    let storefrontA: Record<string, unknown>;
    let storefrontB: Record<string, unknown>;
    let productA1: Record<string, unknown>;
    let productA2: Record<string, unknown>;
    let productB: Record<string, unknown>;
    let variantAStandard: string;
    let variantALarge: string;
    let variantAFamily: string;
    let variantBSmall: string;
    let variantBLarge: string;
    let priceListA: string;
    let priceListB: string;
    let zoneA: string;
    let zoneB: string;
    let slotA: string;
    let collectionPointA: string;
    let collectionPointB: string;
    let activePeriodA: string;
    let withdrawnPeriodA: string;
    let policyPrivacyA: string;
    let policyMarketingA: string;
    let policyPrivacyB: string;
    let credentialInitialA: Credential;
    let credentialExpiredA: Credential;
    let credentialA: Credential;
    let credentialB: Credential;
    let orderA: Record<string, unknown>;
    let orderB: Record<string, unknown>;
    let orderAInternalId = "";
    let addressA: Record<string, unknown>;

    function op(
      method: "get" | "post" | "patch",
      path: string,
      tenant: string,
      subject: string,
      body?: unknown,
    ) {
      const req = request(app.getHttpServer())
        [method](path)
        .set("authorization", `Bearer ${token(subject)}`)
        .set("x-tenant-id", tenant);
      return body === undefined ? req : req.send(body as string | object);
    }

    function publicReq(
      method: "GET" | "POST",
      path: string,
      credential: Credential,
      options: {
        body?: unknown;
        headers?: Record<string, string>;
        ip?: string;
        nonce?: string;
      } = {},
    ) {
      const headers = signedHeaders(credential, method, path, options.body ?? null, {
        nonce: options.nonce,
        ip: options.ip,
      });
      const req =
        method === "GET"
          ? request(app.getHttpServer()).get(path)
          : request(app.getHttpServer()).post(path);
      for (const [key, value] of Object.entries(headers)) req.set(key, value);
      for (const [key, value] of Object.entries(options.headers ?? {})) req.set(key, value);
      return options.body === undefined ? req : req.send(options.body as object);
    }

    async function authEvents(credentialId: string) {
      const result = await admin.query<{ outcome: string; reason: string }>(
        `SELECT outcome, reason FROM commerce_storefront_auth_events
        WHERE credential_id=$1::uuid ORDER BY occurred_at DESC`,
        [credentialId],
      );
      return result.rows;
    }

    beforeAll(async () => {
      admin = new pg.Client({ connectionString });
      await admin.connect();
      await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
        USER_ACCOUNT_A,
        SUBJECT_A,
      ]);
      await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
        USER_ACCOUNT_B,
        SUBJECT_B,
      ]);

      process.env.DATABASE_URL_APP = appConnectionString;
      process.env.DATABASE_URL = appConnectionString;
      process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
      process.env.SUPABASE_JWT_ISSUER = JWT_ISSUER;
      process.env.SUPABASE_JWT_AUDIENCE = JWT_AUDIENCE;
      process.env.STOREFRONT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128";
      process.env.R2_BUCKET = EVIDENCE_BUCKET;
      process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-public-acceptance";
      delete process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL;
      delete process.env.R2_ACCOUNT_ID;
      delete process.env.R2_ACCESS_KEY_ID;
      delete process.env.R2_SECRET_ACCESS_KEY;

      app = await createServer();
      await app.init();
    });

    afterAll(async () => {
      await app?.close().catch(() => undefined);
      await admin?.end().catch(() => undefined);
      process.env = oldEnv;
    });

    it("sets up two independent businesses/storefronts through authorised operator APIs", async () => {
      const createdA = await op("post", "/api/v1/commerce/storefronts", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        branchId: BRANCH_A,
        name: "Acceptance Atelier",
        slug: "acceptance-atelier",
        defaultCurrency: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {
          tagline: "Fire and market spice.",
          description: "Authorised acceptance kitchen.",
          heroTitle: "Atelier fire",
          heroImage: "https://images.example.test/atelier.jpg",
          accentColor: "#8a3b2a",
          contactEmail: "hello@atelier.example.test",
          contactPhone: "+2348000000001",
          address: "1 Acceptance Lane, Abakaliki",
          deliveryNote: "Delivery across the test locality",
          collectionNote: "Collect at the atelier counter",
        },
      }).expect(201);
      storefrontA = createdA.body;
      await op(
        "post",
        `/api/v1/commerce/storefronts/${storefrontA.id as string}/capabilities`,
        TENANT_A,
        SUBJECT_A,
        { capability: "collection", enabled: true, config: {} },
      ).expect(200);

      const createdB = await op("post", "/api/v1/commerce/storefronts", TENANT_B, SUBJECT_B, {
        businessId: BUSINESS_B,
        name: "Acceptance Bistro",
        slug: "acceptance-bistro",
        defaultCurrency: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {
          tagline: "Evening plates, collection only.",
          description: "Independent tenant B storefront.",
          heroTitle: "Bistro nights",
          heroImage: "https://images.example.test/bistro.jpg",
          accentColor: "#1f4d46",
          contactEmail: "table@bistro.example.test",
          contactPhone: "+2348000000002",
          address: "9 Bistro Road, Abakaliki",
          deliveryNote: "Collection only",
          collectionNote: "Collect at the bistro door",
        },
      }).expect(201);
      storefrontB = createdB.body;
      expect(storefrontB.id).not.toBe(storefrontA.id);
      await op(
        "post",
        `/api/v1/commerce/storefronts/${storefrontB.id as string}/capabilities`,
        TENANT_B,
        SUBJECT_B,
        { capability: "collection", enabled: true, config: {} },
      ).expect(200);

      const categoriesA = await op("post", "/api/v1/commerce/categories", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        slug: "acceptance-menu",
        name: "Acceptance Menu",
        status: "active",
      }).expect(201);

      priceListA = (
        await op("post", "/api/v1/commerce/price-lists", TENANT_A, SUBJECT_A, {
          businessId: BUSINESS_A,
          code: "acceptance",
          name: "Acceptance prices",
          currencyCode: "NGN",
          isDefault: true,
        }).expect(201)
      ).body.id;
      priceListB = (
        await op("post", "/api/v1/commerce/price-lists", TENANT_B, SUBJECT_B, {
          businessId: BUSINESS_B,
          code: "acceptance-bistro",
          name: "Bistro prices",
          currencyCode: "NGN",
          isDefault: true,
        }).expect(201)
      ).body.id;

      const createdProductA1 = await op("post", "/api/v1/commerce/products", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        categoryId: categoriesA.body.id,
        slug: "acceptance-smoked-jollof",
        name: "Acceptance Smoked Jollof",
        description: "Server-priced acceptance dish.",
        productType: "menu_item",
        status: "active",
        attributes: {},
        variants: [
          {
            sku: `ACC-${STAMP}-1`,
            name: "Standard",
            optionValues: {},
            position: 0,
            status: "active",
          },
          { sku: `ACC-${STAMP}-2`, name: "Large", optionValues: {}, position: 1, status: "active" },
          {
            sku: `ACC-${STAMP}-3`,
            name: "Family",
            optionValues: {},
            position: 2,
            status: "active",
          },
        ],
      }).expect(201);
      productA1 = createdProductA1.body;
      const variantsA = productA1.variants as Array<{ id: string; name: string }>;
      variantAStandard = variantsA.find((item) => item.name === "Standard")!.id;
      variantALarge = variantsA.find((item) => item.name === "Large")!.id;
      variantAFamily = variantsA.find((item) => item.name === "Family")!.id;

      for (const [variantId, amountMinor] of [
        [variantAStandard, 850_000],
        [variantALarge, 1_200_000],
        [variantAFamily, 1_500_000],
      ] as const) {
        await op("post", `/api/v1/commerce/price-lists/${priceListA}/prices`, TENANT_A, SUBJECT_A, {
          variantId,
          amountMinor,
          taxBehavior: "unspecified",
        }).expect(200);
      }
      await op("post", "/api/v1/commerce/availability", TENANT_A, SUBJECT_A, {
        variantId: variantAStandard,
        availabilityStatus: "in_stock",
      }).expect(200);
      await op("post", "/api/v1/commerce/availability", TENANT_A, SUBJECT_A, {
        variantId: variantALarge,
        availabilityStatus: "out_of_stock",
      }).expect(200);
      await op("post", "/api/v1/commerce/availability", TENANT_A, SUBJECT_A, {
        variantId: variantAFamily,
        availabilityStatus: "preorder",
        leadTimeMinutes: 25,
      }).expect(200);

      const pendingMedia = await op("post", "/api/v1/commerce/media", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        bucket: "external",
        objectKey: "external/acceptance/jollof.jpg",
        publicPath: "https://cdn.example.test/jollof.jpg",
        contentType: "image/jpeg",
        altText: "Smoked jollof",
        rightsNote: "Acceptance fixture rights",
        visibility: "public",
      }).expect(201);
      expect(pendingMedia.body.status).toBe("pending");
      await op(
        "post",
        `/api/v1/commerce/products/${productA1.id as string}/media`,
        TENANT_A,
        SUBJECT_A,
        {
          mediaId: pendingMedia.body.id,
          position: 0,
        },
      ).expect(201);

      const pendingHiddenMedia = await op("post", "/api/v1/commerce/media", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        bucket: "external",
        objectKey: "external/acceptance/hidden.jpg",
        publicPath: "https://cdn.example.test/hidden.jpg",
        contentType: "image/jpeg",
        visibility: "public",
      }).expect(201);
      await op(
        "post",
        `/api/v1/commerce/products/${productA1.id as string}/media`,
        TENANT_A,
        SUBJECT_A,
        {
          mediaId: pendingHiddenMedia.body.id,
          position: 1,
        },
      ).expect(201);

      const privateMediaInserted = await admin.query<{ id: string }>(
        `INSERT INTO commerce_media
           (tenant_id, business_id, bucket, object_key, public_path, content_type, visibility, status, created_by)
         VALUES ($1::uuid, $2::uuid, 'external', 'external/acceptance/private.jpg',
                 'https://cdn.example.test/private.jpg', 'image/jpeg', 'private', 'approved', $3::uuid)
         RETURNING id`,
        [TENANT_A, BUSINESS_A, USER_ACCOUNT_A],
      );
      await op(
        "post",
        `/api/v1/commerce/products/${productA1.id as string}/media`,
        TENANT_A,
        SUBJECT_A,
        {
          mediaId: privateMediaInserted.rows[0]!.id,
          position: 2,
        },
      ).expect(201);

      const mismatchedMediaPath = await op("post", "/api/v1/commerce/media", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        bucket: "bomi-public-acceptance",
        objectKey: `${TENANT_A}/commerce/other-file.jpg`,
        publicPath: "commerce/different-file.jpg",
        contentType: "image/jpeg",
        visibility: "public",
      }).expect(400);
      expect(mismatchedMediaPath.body.code).toBe("media_bucket_not_allowed");

      const bypassMediaStatus = await op("post", "/api/v1/commerce/media", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        bucket: "external",
        objectKey: "external/acceptance/bypass.jpg",
        publicPath: "https://cdn.example.test/bypass.jpg",
        contentType: "image/jpeg",
        visibility: "public",
        status: "approved",
      }).expect(400);
      expect(bypassMediaStatus.body.code).toBe("validation_failed");

      await op("post", "/api/v1/commerce/media", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        bucket: EVIDENCE_BUCKET,
        objectKey: "evidence/acceptance/forbidden.jpg",
        publicPath: "https://cdn.example.test/forbidden.jpg",
        contentType: "image/jpeg",
        visibility: "public",
      })
        .expect(400)
        .expect(({ body }: { body: { code?: string } }) => {
          expect(body.code).toBe("media_bucket_not_allowed");
        });

      await op("post", "/api/v1/commerce/media/upload-intent", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        fileName: "dish.jpg",
        contentType: "image/jpeg",
        byteSize: 1200,
        checksumSha256: "a".repeat(64),
      })
        .expect(503)
        .expect(({ body }: { body: { code?: string } }) => {
          expect(body.code).toBe("public_media_not_configured");
        });

      await op(
        "post",
        `/api/v1/commerce/media/${pendingMedia.body.id as string}/approve`,
        TENANT_A,
        SUBJECT_A,
        {},
      ).expect(200);

      const createdProductA2 = await op("post", "/api/v1/commerce/products", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        categoryId: categoriesA.body.id,
        slug: "acceptance-grilled-fish",
        name: "Acceptance Grilled Fish",
        description: "Second acceptance dish.",
        productType: "menu_item",
        status: "active",
        attributes: {},
        variants: [
          {
            sku: `ACC-${STAMP}-FISH`,
            name: "Standard",
            optionValues: {},
            position: 0,
            status: "active",
          },
        ],
      }).expect(201);
      productA2 = createdProductA2.body;
      const variantA2 = (productA2.variants as Array<{ id: string }>)[0]!.id;
      await op("post", `/api/v1/commerce/price-lists/${priceListA}/prices`, TENANT_A, SUBJECT_A, {
        variantId: variantA2,
        amountMinor: 900_000,
        taxBehavior: "unspecified",
      }).expect(200);
      await op("post", "/api/v1/commerce/availability", TENANT_A, SUBJECT_A, {
        variantId: variantA2,
        availabilityStatus: "in_stock",
      }).expect(200);

      await op(
        "post",
        `/api/v1/commerce/products/${productA1.id as string}/publish`,
        TENANT_A,
        SUBJECT_A,
        { storefrontId: storefrontA.id, priceListId: priceListA },
      ).expect(200);
      await op(
        "post",
        `/api/v1/commerce/products/${productA2.id as string}/publish`,
        TENANT_A,
        SUBJECT_A,
        { storefrontId: storefrontA.id, priceListId: priceListA },
      ).expect(200);

      activePeriodA = (
        await op("post", "/api/v1/commerce/service-periods", TENANT_A, SUBJECT_A, {
          storefrontId: storefrontA.id,
          name: "Lunch service",
          dayOfWeek: 1,
          startTime: "11:30",
          endTime: "14:00",
          position: 0,
        }).expect(201)
      ).body.id;
      withdrawnPeriodA = (
        await op("post", "/api/v1/commerce/service-periods", TENANT_A, SUBJECT_A, {
          storefrontId: storefrontA.id,
          name: "Retired service",
          dayOfWeek: 2,
          startTime: "15:00",
          endTime: "16:00",
          position: 1,
        }).expect(201)
      ).body.id;
      await op(
        "patch",
        `/api/v1/commerce/service-periods/${withdrawnPeriodA}`,
        TENANT_A,
        SUBJECT_A,
        { status: "withdrawn" },
      ).expect(200);

      zoneA = (
        await op("post", "/api/v1/commerce/delivery-zones", TENANT_A, SUBJECT_A, {
          storefrontId: storefrontA.id,
          branchId: BRANCH_A,
          name: "Acceptance locality zone",
          status: "active",
          currencyCode: "NGN",
          deliveryEnabled: true,
          collectionEnabled: true,
          deliveryFeeMinor: 50_000,
          minimumOrderMinor: 300_000,
          freeDeliveryThresholdMinor: 1_200_000,
          leadTimeMinutes: 30,
          capacityPerSlot: 2,
          metadata: {},
        }).expect(201)
      ).body.id;
      await op("post", `/api/v1/commerce/delivery-zones/${zoneA}/areas`, TENANT_A, SUBJECT_A, {
        coverageLevel: "locality",
        countryCode: "NG",
        stateId: STATE,
        lgaId: LGA,
        localityId: LOCALITY,
      }).expect(201);
      slotA = (
        await op("post", `/api/v1/commerce/delivery-zones/${zoneA}/slots`, TENANT_A, SUBJECT_A, {
          dayOfWeek: 1,
          startTime: "09:00",
          endTime: "12:00",
          cutoffMinutes: 30,
          capacity: 2,
        }).expect(201)
      ).body.id;
      collectionPointA = (
        await op("post", "/api/v1/commerce/collection-points", TENANT_A, SUBJECT_A, {
          storefrontId: storefrontA.id,
          branchId: BRANCH_A,
          name: "Atelier counter",
          addressLine: "1 Acceptance Lane",
          instructions: "Call on arrival",
        }).expect(201)
      ).body.id;
      policyPrivacyA = (
        await op("post", "/api/v1/commerce/policy-versions", TENANT_A, SUBJECT_A, {
          policyType: "privacy",
          version: `acceptance-${STAMP}`,
          effectiveAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          status: "active",
          contentHash: "acceptance-privacy-hash",
          documentUrl: "https://example.test/acceptance/privacy",
        }).expect(201)
      ).body.id;
      policyMarketingA = (
        await op("post", "/api/v1/commerce/policy-versions", TENANT_A, SUBJECT_A, {
          policyType: "marketing",
          version: `acceptance-${STAMP}`,
          effectiveAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          status: "active",
          contentHash: "acceptance-marketing-hash",
          documentUrl: "https://example.test/acceptance/marketing",
        }).expect(201)
      ).body.id;

      await op(
        "patch",
        `/api/v1/commerce/storefronts/${storefrontA.id as string}`,
        TENANT_A,
        SUBJECT_A,
        { status: "active", publicationState: "published" },
      ).expect(200);

      const categoryB = await op("post", "/api/v1/commerce/categories", TENANT_B, SUBJECT_B, {
        businessId: BUSINESS_B,
        slug: "acceptance-bistro-menu",
        name: "Bistro Menu",
        status: "active",
      }).expect(201);
      const createdProductB = await op("post", "/api/v1/commerce/products", TENANT_B, SUBJECT_B, {
        businessId: BUSINESS_B,
        categoryId: categoryB.body.id,
        slug: "acceptance-bistro-bowl",
        name: "Acceptance Bistro Bowl",
        description: "Tenant B collection-only dish.",
        productType: "menu_item",
        status: "active",
        attributes: {},
        variants: [
          { sku: `BIS-${STAMP}-1`, name: "Small", optionValues: {}, position: 0, status: "active" },
          { sku: `BIS-${STAMP}-2`, name: "Large", optionValues: {}, position: 1, status: "active" },
        ],
      }).expect(201);
      productB = createdProductB.body;
      const variantsB = productB.variants as Array<{ id: string; name: string }>;
      variantBSmall = variantsB.find((item) => item.name === "Small")!.id;
      variantBLarge = variantsB.find((item) => item.name === "Large")!.id;
      for (const [variantId, amountMinor] of [
        [variantBSmall, 650_000],
        [variantBLarge, 850_000],
      ] as const) {
        await op("post", `/api/v1/commerce/price-lists/${priceListB}/prices`, TENANT_B, SUBJECT_B, {
          variantId,
          amountMinor,
          taxBehavior: "unspecified",
        }).expect(200);
        await op("post", "/api/v1/commerce/availability", TENANT_B, SUBJECT_B, {
          variantId,
          availabilityStatus: "in_stock",
        }).expect(200);
      }
      await op(
        "post",
        `/api/v1/commerce/products/${productB.id as string}/publish`,
        TENANT_B,
        SUBJECT_B,
        { storefrontId: storefrontB.id, priceListId: priceListB },
      ).expect(200);
      zoneB = (
        await op("post", "/api/v1/commerce/delivery-zones", TENANT_B, SUBJECT_B, {
          storefrontId: storefrontB.id,
          name: "Bistro collection zone",
          status: "active",
          currencyCode: "NGN",
          deliveryEnabled: false,
          collectionEnabled: true,
          deliveryFeeMinor: 0,
          minimumOrderMinor: 0,
          leadTimeMinutes: 0,
          metadata: {},
        }).expect(201)
      ).body.id;
      collectionPointB = (
        await op("post", "/api/v1/commerce/collection-points", TENANT_B, SUBJECT_B, {
          storefrontId: storefrontB.id,
          name: "Bistro door",
          addressLine: "9 Bistro Road",
        }).expect(201)
      ).body.id;
      await op("post", "/api/v1/commerce/service-periods", TENANT_B, SUBJECT_B, {
        storefrontId: storefrontB.id,
        name: "Bistro dinner",
        dayOfWeek: 5,
        startTime: "17:00",
        endTime: "21:00",
        position: 0,
      }).expect(201);
      await op(
        "patch",
        `/api/v1/commerce/storefronts/${storefrontB.id as string}`,
        TENANT_B,
        SUBJECT_B,
        { status: "active", publicationState: "published" },
      ).expect(200);

      addressA = {
        recipientName: "Ada Acceptance",
        phone: "08000000001",
        line1: "5 Acceptance Road",
        stateId: STATE,
        lgaId: LGA,
        localityId: LOCALITY,
      };
    });

    it("issues, expires, revokes and rotates storefront credentials with audit events", async () => {
      const issue = async (storefrontId: string, tenant: string, user: string, body: object) => {
        const response = await op(
          "post",
          `/api/v1/commerce/storefronts/${storefrontId}/credentials`,
          tenant,
          user,
          body,
        ).expect(201);
        return {
          id: response.body.credential.id as string,
          keyPrefix: response.body.credential.keyPrefix as string,
          secret: response.body.secret as string,
        };
      };

      credentialInitialA = await issue(storefrontA.id as string, TENANT_A, SUBJECT_A, {
        name: "acceptance-initial",
      });
      credentialExpiredA = await issue(storefrontA.id as string, TENANT_A, SUBJECT_A, {
        name: "acceptance-expired",
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      });
      credentialB = await issue(storefrontB.id as string, TENANT_B, SUBJECT_B, {
        name: "acceptance-bistro-api",
      });

      const expiredResponse = await publicReq(
        "GET",
        "/api/v1/storefront/catalogue",
        credentialExpiredA,
      ).expect(401);
      expect(expiredResponse.body.code).toBe("storefront_unauthorized");
      expect(
        (await authEvents(credentialExpiredA.id)).some(
          (row) => row.reason === "credential_expired",
        ),
      ).toBe(true);

      const rotated = await op(
        "post",
        `/api/v1/commerce/storefronts/${storefrontA.id as string}/credentials/rotate`,
        TENANT_A,
        SUBJECT_A,
        { name: "acceptance-api" },
      ).expect(201);
      credentialA = {
        id: rotated.body.credential.id as string,
        keyPrefix: rotated.body.credential.keyPrefix as string,
        secret: rotated.body.secret as string,
      };

      await publicReq("GET", "/api/v1/storefront/catalogue", credentialInitialA).expect(401);
      expect(
        (await authEvents(credentialInitialA.id)).some(
          (row) => row.reason === "credential_revoked",
        ),
      ).toBe(true);

      const path = "/api/v1/storefront/catalogue";
      const replayHeaders = signedHeaders(credentialA, "GET", path, null);
      await request(app.getHttpServer()).get(path).set(replayHeaders).expect(200);
      await request(app.getHttpServer()).get(path).set(replayHeaders).expect(401);

      const changed = signedHeaders(credentialA, "GET", path, null);
      changed["x-storefront-signature"] = "0".repeat(64);
      await request(app.getHttpServer()).get(path).set(changed).expect(401);

      const stale = signedHeaders(credentialA, "GET", path, null, {
        timestamp: String(Math.floor(Date.now() / 1000) - 1000),
      });
      await request(app.getHttpServer()).get(path).set(stale).expect(401);

      const eventsA = await authEvents(credentialA.id);
      expect(eventsA.some((row) => row.reason === "nonce_replay")).toBe(true);
      expect(eventsA.some((row) => row.reason === "signature_invalid")).toBe(true);

      const rotatedEncryption = await op(
        "post",
        `/api/v1/commerce/storefronts/${storefrontA.id as string}/credentials/rotate-encryption`,
        TENANT_A,
        SUBJECT_A,
        {},
      ).expect(200);
      expect(rotatedEncryption.body.currentKeyVersion).toBe(2);

      await publicReq("GET", "/api/v1/commerce/storefronts", credentialA).expect(401);

      const listB = await op("get", "/api/v1/commerce/storefronts", TENANT_B, SUBJECT_B).expect(
        200,
      );
      expect(listB.body.some((row: { id: string }) => row.id === storefrontA.id)).toBe(false);
      expect(listB.body.some((row: { id: string }) => row.id === storefrontB.id)).toBe(true);
      await op(
        "get",
        `/api/v1/commerce/storefronts/${storefrontA.id as string}`,
        TENANT_B,
        SUBJECT_B,
      ).expect(404);
      await op("post", "/api/v1/commerce/storefronts", TENANT_B, SUBJECT_B, {
        businessId: BUSINESS_A,
        name: "Cross tenant storefront",
        slug: "cross-tenant-storefront",
        defaultCurrency: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {},
      }).expect(404);
    });

    it("completes the full delivery customer journey with server-authoritative pricing and tracking", async () => {
      const catalogue = await publicReq("GET", "/api/v1/storefront/catalogue", credentialA).expect(
        200,
      );
      expect(catalogue.body.storefront.id).toBe(storefrontA.id);
      expect(catalogue.body.storefront.name).toBe("Acceptance Atelier");
      expect(catalogue.body.storefront.publicConfig.heroTitle).toBe("Atelier fire");
      expect(catalogue.body.storefront.publicConfig.accentColor).toBe("#8a3b2a");
      expect(catalogue.body.revision).toBeTruthy();
      expect(catalogue.body.servicePeriods.map((row: { id: string }) => row.id)).toContain(
        activePeriodA,
      );
      expect(catalogue.body.servicePeriods.map((row: { id: string }) => row.id)).not.toContain(
        withdrawnPeriodA,
      );

      const catalogueProduct = catalogue.body.products.find(
        (row: { id: string }) => row.id === productA1.id,
      );
      expect(catalogueProduct).toBeTruthy();
      expect(catalogueProduct.media).toHaveLength(1);
      expect(catalogueProduct.media[0].url).toBe("https://cdn.example.test/jollof.jpg");
      const variantStatus = Object.fromEntries(
        catalogueProduct.variants.map((row: { name: string; availabilityStatus: string }) => [
          row.name,
          row.availabilityStatus,
        ]),
      );
      expect(variantStatus).toEqual({
        Standard: "in_stock",
        Large: "out_of_stock",
        Family: "preorder",
      });

      const productResponse = await publicReq(
        "GET",
        "/api/v1/storefront/catalogue/acceptance-smoked-jollof",
        credentialA,
      ).expect(200);
      expect(productResponse.body.variants).toHaveLength(3);

      const geography = await publicReq("GET", "/api/v1/storefront/geography", credentialA).expect(
        200,
      );
      expect(geography.body.countries.some((row: { code: string }) => row.code === "NG")).toBe(
        true,
      );
      expect(geography.body.states.some((row: { id: string }) => row.id === STATE)).toBe(true);

      const policiesA = await publicReq("GET", "/api/v1/storefront/policies", credentialA).expect(
        200,
      );
      expect(policiesA.body.some((row: { id: string }) => row.id === policyPrivacyA)).toBe(true);
      expect(policiesA.body.some((row: { id: string }) => row.id === policyMarketingA)).toBe(true);

      const optionsA = await publicReq(
        "GET",
        "/api/v1/storefront/delivery/options",
        credentialA,
      ).expect(200);
      const zoneOptionA = optionsA.body.zones.find((row: { id: string }) => row.id === zoneA);
      expect(zoneOptionA).toBeTruthy();
      expect(optionsA.body.capabilities).toEqual({ delivery: true, collection: true });
      expect(optionsA.body.delivery).toMatchObject({
        serviceEnabled: true,
        available: true,
        coverageConfigured: true,
        hasActiveSlots: true,
        reason: null,
      });
      expect(optionsA.body.collection).toMatchObject({
        available: true,
        reason: null,
      });
      expect(zoneOptionA.deliveryEnabled).toBe(true);
      expect(zoneOptionA.deliveryAvailable).toBe(true);
      expect(zoneOptionA.collectionEnabled).toBe(true);
      expect(zoneOptionA.coverageAreas).toEqual([
        { coverageLevel: "locality", stateId: STATE, lgaId: LGA, localityId: LOCALITY },
      ]);
      expect(zoneOptionA.slots.some((row: { id: string }) => row.id === slotA)).toBe(true);
      expect(
        zoneOptionA.collectionPoints.some((row: { id: string }) => row.id === collectionPointA),
      ).toBe(true);

      const requestedFor = nextMondayAtTen();
      const quoteResponse = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
        body: {
          items: [{ productId: productA1.id, variantId: variantAStandard, quantity: 1 }],
          requestedFor,
          fulfilment: { method: "delivery", zoneId: zoneA, slotId: slotA, address: addressA },
        },
      }).expect(201);
      const quote = quoteResponse.body;
      expect(quote.subtotalMinor).toBe(850_000);
      expect(quote.deliveryFeeMinor).toBe(50_000);
      expect(quote.totalMinor).toBe(900_000);
      expect(quote.deliverySlotId).toBe(slotA);

      const unavailableVariantQuote = await publicReq(
        "POST",
        "/api/v1/storefront/quotes",
        credentialA,
        {
          body: {
            items: [{ productId: productA1.id, variantId: variantALarge, quantity: 1 }],
            fulfilment: { method: "delivery", address: addressA },
          },
        },
      ).expect(409);
      expect(unavailableVariantQuote.body.code).toBe("item_unavailable");

      const outOfCoverageQuote = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
        body: {
          items: [{ productId: productA1.id, variantId: variantAStandard, quantity: 1 }],
          fulfilment: {
            method: "delivery",
            address: {
              recipientName: "Ada Acceptance",
              phone: "08000000001",
              line1: "5 Acceptance Road",
              stateId: "00000000-0000-4000-8000-000000000099",
            },
          },
        },
      }).expect(409);
      expect(outOfCoverageQuote.body.code).toBe("delivery_unavailable");

      const tamperedQuote = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
        body: {
          items: [{ productId: productA1.id, variantId: variantAStandard, quantity: 1 }],
          fulfilment: { method: "collection", collectionPointId: collectionPointA },
          totalMinor: 1,
        },
      }).expect(400);
      expect(tamperedQuote.body.code).toBe("validation_failed");

      const orderInput = {
        quoteId: quote.id,
        customer: {
          fullName: "Ada Acceptance",
          phone: "08000000001",
          email: "ada@example.test",
        },
        consents: [
          { policyVersionId: policyPrivacyA, consentType: "privacy", granted: true },
          { policyVersionId: policyMarketingA, consentType: "marketing", granted: false },
        ],
      };
      const idempotencyKey = `acceptance-order-${STAMP}`;
      const orderResponse = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderInput,
        headers: { "idempotency-key": idempotencyKey },
      }).expect(201);
      orderA = orderResponse.body;
      expect(orderA.reference).toMatch(/^ORD-[A-F0-9]{12}$/);
      expect(orderA.status).toBe("pending");
      expect(orderA.totalMinor).toBe(900_000);
      expect(orderA.guestAccessToken).toBeTruthy();
      expect(orderA.id).toBeUndefined();
      expect(orderA.customerId).toBeUndefined();
      expect(orderA.storefrontId).toBeUndefined();
      expect(orderA.businessId).toBeUndefined();

      const replay = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderInput,
        headers: { "idempotency-key": idempotencyKey },
      }).expect(201);
      expect(replay.body.reference).toBe(orderA.reference);
      expect(replay.body.idempotentReplay).toBe(true);
      expect(replay.body.guestAccessToken).toBeUndefined();
      expect(replay.body.id).toBeUndefined();

      const idempotencyConflict = await publicReq(
        "POST",
        "/api/v1/storefront/orders",
        credentialA,
        {
          body: {
            ...orderInput,
            customer: { fullName: "Different Guest", phone: "08000000009" },
          },
          headers: { "idempotency-key": idempotencyKey },
        },
      ).expect(409);
      expect(idempotencyConflict.body.code).toBe("idempotency_conflict");

      const reusedQuote = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderInput,
        headers: { "idempotency-key": `${idempotencyKey}-reuse` },
      }).expect(409);
      expect(reusedQuote.body.code).toBe("quote_expired");

      const guestPath = `/api/v1/storefront/orders/${orderA.reference as string}`;
      await publicReq("GET", guestPath, credentialA, {
        headers: { "x-guest-token": orderA.guestAccessToken as string },
      }).expect(200);
      await publicReq("GET", guestPath, credentialA).expect(404);
      await publicReq("GET", guestPath, credentialA, {
        headers: { "x-guest-token": "wrong-guest-token-value" },
      }).expect(404);

      const operatorSearch = await op(
        "get",
        `/api/v1/commerce/orders?q=${encodeURIComponent(orderA.reference as string)}&storefrontId=${storefrontA.id as string}&status=pending&fulfilmentMethod=delivery`,
        TENANT_A,
        SUBJECT_A,
      ).expect(200);
      expect(operatorSearch.body).toHaveLength(1);
      orderAInternalId = operatorSearch.body[0].id as string;
      expect(operatorSearch.body[0].storefrontName).toBe("Acceptance Atelier");
      expect(operatorSearch.body[0].branchName).toBeTruthy();
      expect(operatorSearch.body[0].allowedTransitions).toEqual(
        expect.arrayContaining(["confirmed", "cancelled", "rejected"]),
      );

      const operatorOrderA = await op(
        "get",
        `/api/v1/commerce/orders/${orderAInternalId}`,
        TENANT_A,
        SUBJECT_A,
      ).expect(200);
      expect(operatorOrderA.body.reference).toBe(orderA.reference);
      expect(operatorOrderA.body.storefrontName).toBe("Acceptance Atelier");
      expect(
        operatorOrderA.body.events.some(
          (event: { eventType: string }) => event.eventType === "order_placed",
        ),
      ).toBe(true);

      await op("get", `/api/v1/commerce/orders/${orderAInternalId}`, TENANT_B, SUBJECT_B).expect(
        404,
      );

      const assigned = await op(
        "post",
        `/api/v1/commerce/orders/${orderAInternalId}/assign`,
        TENANT_A,
        SUBJECT_A,
        { assignedUserAccountId: "11111111-1111-4111-8111-111111111111" },
      ).expect(200);
      expect(assigned.body.assignedToName).toBeTruthy();
      const duplicateAssignment = await op(
        "post",
        `/api/v1/commerce/orders/${orderAInternalId}/assign`,
        TENANT_A,
        SUBJECT_A,
        { assignedUserAccountId: "11111111-1111-4111-8111-111111111111" },
      ).expect(200);
      expect(
        duplicateAssignment.body.events.filter(
          (event: { eventType: string }) => event.eventType === "order_assigned",
        ),
      ).toHaveLength(1);

      await op("post", `/api/v1/commerce/orders/${orderAInternalId}/status`, TENANT_A, SUBJECT_A, {
        status: "confirmed",
        reason: "acceptance review",
      }).expect(200);
      await op("post", `/api/v1/commerce/orders/${orderAInternalId}/status`, TENANT_A, SUBJECT_A, {
        status: "completed",
      }).expect(409);

      const tracked = await publicReq("GET", guestPath, credentialA, {
        headers: { "x-guest-token": orderA.guestAccessToken as string },
      }).expect(200);
      expect(tracked.body.status).toBe("confirmed");
      expect(tracked.body.id).toBeUndefined();
      expect(tracked.body.customerId).toBeUndefined();
      expect(tracked.body.contactEmail).toBeUndefined();
      expect(
        tracked.body.events.some(
          (event: { eventType: string }) => event.eventType === "status_confirmed",
        ),
      ).toBe(true);

      const consents = await admin.query<{ consent_type: string; granted: boolean }>(
        `SELECT consent_type, granted FROM commerce_consents
        WHERE customer_id=(SELECT customer_id FROM commerce_orders WHERE id=$1::uuid)
        ORDER BY consent_type`,
        [orderAInternalId],
      );
      expect(consents.rows).toEqual([
        { consent_type: "marketing", granted: false },
        { consent_type: "privacy", granted: true },
      ]);
      const audit = await admin.query<{ action: string }>(
        `SELECT action FROM audit_events
        WHERE tenant_id=$1::uuid AND action IN ('commerce.quote_created','commerce.order_placed')
          AND payload->>'storefrontId'=$2`,
        [TENANT_A, storefrontA.id],
      );
      expect(new Set(audit.rows.map((row) => row.action))).toEqual(
        new Set(["commerce.quote_created", "commerce.order_placed"]),
      );
    });

    it("completes the collection journey, blocks missing policy and isolates tenant B", async () => {
      const catalogueB = await publicReq("GET", "/api/v1/storefront/catalogue", credentialB).expect(
        200,
      );
      expect(catalogueB.body.storefront.id).toBe(storefrontB.id);
      expect(catalogueB.body.storefront.publicConfig.heroTitle).toBe("Bistro nights");
      expect(catalogueB.body.products.map((row: { id: string }) => row.id)).toEqual([productB.id]);
      expect(catalogueB.body.servicePeriods).toHaveLength(1);

      const optionsB = await publicReq(
        "GET",
        "/api/v1/storefront/delivery/options",
        credentialB,
      ).expect(200);
      const zoneOptionB = optionsB.body.zones.find((row: { id: string }) => row.id === zoneB);
      expect(optionsB.body.delivery).toMatchObject({
        serviceEnabled: false,
        available: false,
      });
      expect(optionsB.body.collection).toMatchObject({ available: true, reason: null });
      expect(zoneOptionB).toMatchObject({
        deliveryEnabled: false,
        deliveryAvailable: false,
        collectionEnabled: true,
        deliveryFeeMinor: 0,
      });
      expect(
        zoneOptionB.collectionPoints.some((row: { id: string }) => row.id === collectionPointB),
      ).toBe(true);

      const policiesBefore = await publicReq(
        "GET",
        "/api/v1/storefront/policies",
        credentialB,
      ).expect(200);
      expect(policiesBefore.body).toEqual([]);

      const collectionQuote = await publicReq("POST", "/api/v1/storefront/quotes", credentialB, {
        body: {
          items: [{ productId: productB.id, variantId: variantBLarge, quantity: 2 }],
          fulfilment: { method: "collection", collectionPointId: collectionPointB },
        },
      }).expect(201);
      expect(collectionQuote.body.subtotalMinor).toBe(1_700_000);
      expect(collectionQuote.body.deliveryFeeMinor).toBe(0);
      expect(collectionQuote.body.totalMinor).toBe(1_700_000);
      expect(collectionQuote.body.collectionPointId).toBe(collectionPointB);

      const missingPolicyOrder = await publicReq("POST", "/api/v1/storefront/orders", credentialB, {
        body: {
          quoteId: collectionQuote.body.id,
          customer: { fullName: "Bola Bistro", phone: "08000000002" },
          consents: [
            {
              policyVersionId: "00000000-0000-4000-8000-0000000000aa",
              consentType: "privacy",
              granted: true,
            },
          ],
        },
        headers: { "idempotency-key": `bistro-missing-policy-${STAMP}` },
      }).expect(409);
      expect(missingPolicyOrder.body.code).toBe("privacy_policy_not_configured");

      policyPrivacyB = (
        await op("post", "/api/v1/commerce/policy-versions", TENANT_B, SUBJECT_B, {
          businessId: BUSINESS_B,
          policyType: "privacy",
          version: `bistro-${STAMP}`,
          effectiveAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
          status: "active",
          contentHash: "bistro-privacy-hash",
          documentUrl: "https://example.test/bistro/privacy",
        }).expect(201)
      ).body.id;

      const policyB = await op(
        "get",
        "/api/v1/commerce/policy-versions",
        TENANT_B,
        SUBJECT_B,
      ).expect(200);
      expect(policyB.body.some((row: { id: string }) => row.id === policyPrivacyB)).toBe(true);
      const publicPoliciesB = await publicReq(
        "GET",
        "/api/v1/storefront/policies",
        credentialB,
      ).expect(200);
      expect(publicPoliciesB.body.map((row: { id: string }) => row.id)).toContain(policyPrivacyB);

      const orderResponse = await publicReq("POST", "/api/v1/storefront/orders", credentialB, {
        body: {
          quoteId: collectionQuote.body.id,
          customer: { fullName: "Bola Bistro", phone: "08000000002" },
          consents: [{ policyVersionId: policyPrivacyB, consentType: "privacy", granted: true }],
        },
        headers: { "idempotency-key": `bistro-order-${STAMP}` },
      }).expect(201);
      orderB = orderResponse.body;
      expect(orderB.totalMinor).toBe(1_700_000);
      expect((orderB.lines as Array<{ variantName: string }>)[0]?.variantName).toBe("Large");

      const deliveryAttempt = await publicReq("POST", "/api/v1/storefront/quotes", credentialB, {
        body: {
          items: [{ productId: productB.id, variantId: variantBSmall, quantity: 1 }],
          fulfilment: { method: "delivery", address: addressA },
        },
      }).expect(409);
      expect(deliveryAttempt.body.code).toBe("delivery_unavailable");

      const orderBPath = `/api/v1/storefront/orders/${orderB.reference as string}`;
      await publicReq("GET", orderBPath, credentialB, {
        headers: { "x-guest-token": orderB.guestAccessToken as string },
      }).expect(200);
      await publicReq("GET", orderBPath, credentialA, {
        headers: { "x-guest-token": orderB.guestAccessToken as string },
      }).expect(404);

      await publicReq(
        "GET",
        "/api/v1/storefront/catalogue/acceptance-bistro-bowl",
        credentialA,
      ).expect(404);
      await publicReq(
        "GET",
        "/api/v1/storefront/catalogue/acceptance-smoked-jollof",
        credentialB,
      ).expect(404);

      const ordersB = await op("get", "/api/v1/commerce/orders", TENANT_B, SUBJECT_B).expect(200);
      expect(ordersB.body.map((row: { reference: string }) => row.reference)).toContain(
        orderB.reference,
      );
      expect(ordersB.body.map((row: { reference: string }) => row.reference)).not.toContain(
        orderA.reference,
      );
      const ordersA = await op("get", "/api/v1/commerce/orders", TENANT_A, SUBJECT_A).expect(200);
      expect(ordersA.body.map((row: { reference: string }) => row.reference)).toContain(
        orderA.reference,
      );
      expect(ordersA.body.map((row: { reference: string }) => row.reference)).not.toContain(
        orderB.reference,
      );
    });

    it("handles missing configuration, withdrawn availability and unpublished storefronts safely", async () => {
      const unconfiguredFilter = await publicReq(
        "GET",
        `/api/v1/storefront/delivery/options?stateId=00000000-0000-4000-8000-000000000099`,
        credentialA,
      ).expect(200);
      expect(unconfiguredFilter.body.zones).toEqual([]);

      await op(
        "post",
        `/api/v1/commerce/products/${productA2.id as string}/withdraw`,
        TENANT_A,
        SUBJECT_A,
        { storefrontId: storefrontA.id },
      ).expect(200);
      const afterWithdraw = await publicReq(
        "GET",
        "/api/v1/storefront/catalogue",
        credentialA,
      ).expect(200);
      expect(
        afterWithdraw.body.products.some((row: { id: string }) => row.id === productA2.id),
      ).toBe(false);
      await publicReq(
        "GET",
        "/api/v1/storefront/catalogue/acceptance-grilled-fish",
        credentialA,
      ).expect(404);

      const draft = await op("post", "/api/v1/commerce/storefronts", TENANT_A, SUBJECT_A, {
        businessId: BUSINESS_A,
        name: "Acceptance Draft",
        slug: "acceptance-draft",
        defaultCurrency: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {},
      }).expect(201);
      const draftCredentialResponse = await op(
        "post",
        `/api/v1/commerce/storefronts/${draft.body.id as string}/credentials`,
        TENANT_A,
        SUBJECT_A,
        { name: "acceptance-draft-key" },
      ).expect(201);
      const draftCredential: Credential = {
        id: draftCredentialResponse.body.credential.id,
        keyPrefix: draftCredentialResponse.body.credential.keyPrefix,
        secret: draftCredentialResponse.body.secret,
      };
      const unpublished = await publicReq(
        "GET",
        "/api/v1/storefront/catalogue",
        draftCredential,
      ).expect(404);
      expect(unpublished.body.code).toBe("storefront_not_published");

      const failedUpload = await op(
        "post",
        "/api/v1/commerce/media/upload-intent",
        TENANT_A,
        SUBJECT_A,
        {
          businessId: BUSINESS_A,
          fileName: "dish.jpg",
          contentType: "image/jpeg",
          byteSize: 1200,
          checksumSha256: "b".repeat(64),
        },
      ).expect(503);
      expect(failedUpload.body.code).toBe("public_media_not_configured");
    });

    it("enforces HTTP rate limiting and reports SC-REG authentication posture", async () => {
      await admin.query(
        `INSERT INTO commerce_rate_limit_counters (bucket_key, window_start, hit_count)
       SELECT bucket_key, to_timestamp(floor(extract(epoch from clock_timestamp()) / 60) * 60 + offset_seconds), 1000000
         FROM (VALUES ($1), ($2)) AS bucket(bucket_key)
         CROSS JOIN (VALUES (0), (60)) AS offset_window(offset_seconds)
       ON CONFLICT (bucket_key, window_start) DO UPDATE SET hit_count = 1000000`,
        [
          `storefront:auth:ip:${RATE_LIMIT_IP}`,
          `storefront:auth:keyip:${credentialA.keyPrefix}:${RATE_LIMIT_IP}`,
        ],
      );
      const limited = await publicReq("GET", "/api/v1/storefront/catalogue", credentialA, {
        ip: RATE_LIMIT_IP,
      }).expect(429);
      expect(limited.body.code).toBe("rate_limited");

      const rateLimitedEvents = await admin.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM commerce_storefront_auth_events
        WHERE outcome='rate_limited' AND reason='auth_rate_limit'`,
      );
      expect(rateLimitedEvents.rows[0]?.count).toBeGreaterThanOrEqual(1);

      const posture = await op(
        "get",
        "/api/v1/commerce/security/posture?windowMinutes=60",
        TENANT_A,
        SUBJECT_A,
      ).expect(200);
      expect(posture.body.credentials.active).toBeGreaterThanOrEqual(1);
      expect(posture.body.credentials.revoked).toBeGreaterThanOrEqual(1);
      const reasons = new Set(
        posture.body.authEvents.map((event: { reason: string }) => event.reason),
      );
      expect(reasons.has("credential_expired")).toBe(true);
      expect(reasons.has("credential_revoked")).toBe(true);
      expect(reasons.has("signature_invalid")).toBe(true);
      expect(reasons.has("nonce_replay")).toBe(true);
    });
  },
);
