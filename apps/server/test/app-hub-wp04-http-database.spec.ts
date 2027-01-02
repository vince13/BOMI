/**
 * BOMI App Hub WP04 — signed storefront Moments integration contract for D Sams.
 * Disposable PostgreSQL + real NestJS HTTP + signed storefront auth + private storage simulation.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import sharp from "sharp";
import request from "supertest";
import {
  canonicalRequest,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  hashSecret,
  signRequest,
} from "../src/infrastructure/storefront/credential-crypto";
import { createServer } from "../src/main";
import { writeLocalMomentsObject } from "../src/modules/moments/application/moments-storage";

const enabled = Boolean(
  process.env.DATABASE_URL_APP &&
    process.env.DATABASE_ADMIN_URL &&
    process.env.STOREFRONT_CREDENTIAL_KEY &&
    process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR,
);
const describeDb = enabled ? describe : describe.skip;

const tenantA = "a7030001-0000-4000-8000-000000000001";
const tenantB = "b7030001-0000-4000-8000-000000000001";
const legalA = "a7030001-0000-4000-8000-000000000010";
const legalB = "b7030001-0000-4000-8000-000000000010";
const businessA1 = "a7030001-0000-4000-8000-0000000000a1";
const businessA2 = "a7030001-0000-4000-8000-0000000000a2";
const businessB1 = "b7030001-0000-4000-8000-0000000000b1";
const installationA1 = "a7030001-0000-4000-8000-0000000000c1";
const installationA2 = "a7030001-0000-4000-8000-0000000000c2";
const installationB1 = "b7030001-0000-4000-8000-0000000000c1";
const appId = "b0a00000-0000-4000-8000-000000000001";
const appVersionId = "b0a00000-0000-4000-8000-000000000011";

const storefrontA1 = "a7030001-0000-4000-8000-0000000001c1";
const storefrontA1b = "a7030001-0000-4000-8000-0000000001c2";
const storefrontA2 = "a7030001-0000-4000-8000-0000000002c1";
const storefrontB1 = "b7030001-0000-4000-8000-0000000001c1";

const channelA1 = "a7030001-0000-4000-8000-0000000001d1";
const channelA2 = "a7030001-0000-4000-8000-0000000002d1";
const channelB1 = "b7030001-0000-4000-8000-0000000001d1";
const placementA1 = "a7030001-0000-4000-8000-0000000001e1";
const placementA2 = "a7030001-0000-4000-8000-0000000002e1";
const placementB1 = "b7030001-0000-4000-8000-0000000001e1";

const adminA1 = "a7031001-0000-4000-8000-000000000001";
const adminA2 = "a7031001-0000-4000-8000-000000000002";
const adminB1 = "b7031001-0000-4000-8000-000000000001";
const subjectAdminA1 = "a7032001-0000-4000-8000-000000000001";
const subjectAdminA2 = "a7032001-0000-4000-8000-000000000002";
const subjectAdminB1 = "b7032001-0000-4000-8000-000000000001";

const categoryA1 = "a7030001-0000-4000-8000-0000000001f1";
const categoryA2 = "a7030001-0000-4000-8000-0000000002f1";
const categoryB1 = "b7030001-0000-4000-8000-0000000001f1";

const eventA1 = "a7030001-0000-4000-8000-0000000001a1";
const eventA1Private = "a7030001-0000-4000-8000-0000000001a2";
const eventA1Draft = "a7030001-0000-4000-8000-0000000001a3";
const eventA1Suspended = "a7030001-0000-4000-8000-0000000001a4";
const eventA2 = "a7030001-0000-4000-8000-0000000002a1";
const eventB1 = "b7030001-0000-4000-8000-0000000001a1";

const grantSeedA1 = "a7030001-0000-4000-8000-0000000001b1";
const grantSeedA2 = "a7030001-0000-4000-8000-0000000002b1";
const grantSeedB1 = "b7030001-0000-4000-8000-0000000001b1";
const sessionA1Jpeg = "a7030001-0000-4000-8000-0000000001s1".replace("s", "5");
const sessionA1Png = "a7030001-0000-4000-8000-0000000001s2".replace("s", "5");
const sessionA1Pending = "a7030001-0000-4000-8000-0000000001s3".replace("s", "5");
const sessionA2 = "a7030001-0000-4000-8000-0000000002s1".replace("s", "5");
const sessionB1 = "b7030001-0000-4000-8000-0000000001s1".replace("s", "5");

const mediaA1JpegId = "a7030001-0000-4000-8000-0000000001m1".replace("m", "6");
const mediaA1PngId = "a7030001-0000-4000-8000-0000000001m2".replace("m", "6");
const mediaA1PendingId = "a7030001-0000-4000-8000-0000000001m3".replace("m", "6");
const mediaA2Id = "a7030001-0000-4000-8000-0000000002m1".replace("m", "6");
const mediaB1Id = "b7030001-0000-4000-8000-0000000001m1".replace("m", "6");

const jpegBytes = Buffer.from("wp04-alpha-jpeg-original-bytes", "utf8");
const pngBytes = Buffer.from("wp04-alpha-png-original-bytes", "utf8");
const pendingBytes = Buffer.from("wp04-alpha-pending-bytes", "utf8");
const a2Bytes = Buffer.from("wp04-a2-jpeg-bytes", "utf8");
const b1Bytes = Buffer.from("wp04-b1-jpeg-bytes", "utf8");
const thumbJpeg = Buffer.from("wp04-alpha-thumb-jpeg", "utf8");
const thumbPng = Buffer.from("wp04-alpha-thumb-png", "utf8");
const thumbA2 = Buffer.from("wp04-a2-thumb", "utf8");
const thumbB1 = Buffer.from("wp04-b1-thumb", "utf8");

const secret = process.env.SUPABASE_JWT_SECRET ?? "app-hub-wp04-test-secret";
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

function authHeaders(userId: string, subject: string, tenantId: string) {
  return {
    authorization: `Bearer ${jwt(subject)}`,
    "x-tenant-id": tenantId,
  };
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

describeDb("BOMI Moments WP04 — signed storefront contract for D Sams", () => {
  let app: INestApplication;
  let admin: Client;
  const credentials = new Map<string, { id: string; keyPrefix: string; secret: string }>();
  let signedCounter = 0;

  jest.setTimeout(240_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.STOREFRONT_CREDENTIAL_KEY ??= Buffer.alloc(32, 23).toString("base64");
    process.env.STOREFRONT_CREDENTIAL_KEY_VERSION ??= "1";
    process.env.MOMENTS_PUBLIC_BASE_URL ??= "https://bomi.example.test";
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;

    for (const [label, id] of [
      ["sfA1", "a7033001-0000-4000-8000-000000000001"],
      ["sfA1b", "a7033001-0000-4000-8000-000000000002"],
      ["sfA2", "a7033001-0000-4000-8000-000000000003"],
      ["sfB1", "b7033001-0000-4000-8000-000000000001"],
    ] as const) {
      credentials.set(label, {
        id,
        keyPrefix: generateCredentialKeyPrefix(),
        secret: randomBytes(32).toString("base64url"),
      });
    }

    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed();
    await writeLocalMomentsObject({
      objectKey: `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Jpeg}.jpg`,
      bytes: jpegBytes,
    });
    await writeLocalMomentsObject({
      objectKey: `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Png}.png`,
      bytes: pngBytes,
    });
    await writeLocalMomentsObject({
      objectKey: `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Pending}.jpg`,
      bytes: pendingBytes,
    });
    await writeLocalMomentsObject({
      objectKey: `${tenantA}/moments/${installationA2}/${eventA2}/${sessionA2}.jpg`,
      bytes: a2Bytes,
    });
    await writeLocalMomentsObject({
      objectKey: `${tenantB}/moments/${installationB1}/${eventB1}/${sessionB1}.jpg`,
      bytes: b1Bytes,
    });
    for (const [key, bytes] of [
      [`${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Jpeg}.thumb.jpg`, thumbJpeg],
      [`${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Png}.thumb.jpg`, thumbPng],
      [`${tenantA}/moments/${installationA2}/${eventA2}/${sessionA2}.thumb.jpg`, thumbA2],
      [`${tenantB}/moments/${installationB1}/${eventB1}/${sessionB1}.thumb.jpg`, thumbB1],
    ] as const) {
      await writeLocalMomentsObject({ objectKey: key, bytes });
    }
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
         ($1, 'WP04 Tenant A', 'active'), ($2, 'WP04 Tenant B', 'active')`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $4, 'active'), ($2, $5, 'active'), ($3, $6, 'active')`,
      [adminA1, adminA2, adminB1, subjectAdminA1, subjectAdminA2, subjectAdminB1],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'), ($1, $4, 'active'), ($2, $5, 'active')`,
      [tenantA, tenantB, adminA1, adminA2, adminB1],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'WP04 Tenant A Ltd', 'active', $3),
         ($4, $5, 'WP04 Tenant B Ltd', 'active', $6)`,
      [legalA, tenantA, adminA1, legalB, tenantB, adminB1],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Events', 'active', $4),
         ($5, $2, $3, 'Alpha Catering', 'active', $6),
         ($7, $8, $9, 'Beta Bakery', 'active', $10)`,
      [businessA1, tenantA, legalA, adminA1, businessA2, adminA2, businessB1, tenantB, legalB, adminB1],
    );
    await admin.query(
      `INSERT INTO app_installations
         (id, tenant_id, business_id, app_id, app_version_id, installed_version, status, installed_by)
       VALUES
         ($1, $2, $3, $7, $8, '1.0.0', 'active', $4),
         ($5, $2, $6, $7, $8, '1.0.0', 'active', $9),
         ($10, $11, $12, $7, $8, '1.0.0', 'active', $13)`,
      [
        installationA1,
        tenantA,
        businessA1,
        adminA1,
        installationA2,
        businessA2,
        appId,
        appVersionId,
        adminA2,
        installationB1,
        tenantB,
        businessB1,
        adminB1,
      ],
    );
    for (const [tenantId, businessId, installationId, actor] of [
      [tenantA, businessA1, installationA1, adminA1],
      [tenantA, businessA2, installationA2, adminA2],
      [tenantB, businessB1, installationB1, adminB1],
    ] as const) {
      await admin.query(
        `INSERT INTO app_installation_config_versions
           (tenant_id, business_id, installation_id, version, schema_ref, schema_version, config, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 1, 'bomi.moments.config.v1', 1,
                 '{"uploadMaxBytes":2097152,"allowedImageTypes":["image/jpeg","image/png"],"retentionDays":30,"defaultGalleryVisibility":"public","guestUploadsEnabledByDefault":true}'::jsonb,
                 $4::uuid)`,
        [tenantId, businessId, installationId, actor],
      );
    }
    for (const [id, tenant, business, name, slug] of [
      [storefrontA1, tenantA, businessA1, "Alpha Events Website", "alpha-events"],
      [storefrontA1b, tenantA, businessA1, "Alpha No Channel", "alpha-no-channel"],
      [storefrontA2, tenantA, businessA2, "Alpha Catering Website", "alpha-catering"],
      [storefrontB1, tenantB, businessB1, "Beta Website", "beta-website"],
    ] as const) {
      await admin.query(
        `INSERT INTO commerce_storefronts
           (id, tenant_id, business_id, name, slug, status, publication_state,
            default_currency, time_zone, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'active', 'published',
                 'NGN', 'Africa/Lagos', $6::uuid)`,
        [id, tenant, business, name, slug, adminA1],
      );
    }
    for (const [label, tenant, storefront, actor] of [
      ["sfA1", tenantA, storefrontA1, adminA1],
      ["sfA1b", tenantA, storefrontA1b, adminA1],
      ["sfA2", tenantA, storefrontA2, adminA2],
      ["sfB1", tenantB, storefrontB1, adminB1],
    ] as const) {
      const credential = credentials.get(label)!;
      const encrypted = encryptSigningSecret(credential.secret);
      await admin.query(
        `INSERT INTO commerce_storefront_credentials
           (id, tenant_id, storefront_id, name, key_prefix, secret_hash,
            signing_ciphertext, signing_iv, signing_tag, key_version, status, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, 'active', $11::uuid)`,
        [
          credential.id,
          tenant,
          storefront,
          `${label} credential`,
          credential.keyPrefix,
          hashSecret(credential.secret),
          encrypted.ciphertext,
          encrypted.iv,
          encrypted.tag,
          encrypted.keyVersion,
          actor,
        ],
      );
    }
    for (const [id, tenant, business, storefront, actor] of [
      [channelA1, tenantA, businessA1, storefrontA1, adminA1],
      [channelA2, tenantA, businessA2, storefrontA2, adminA2],
      [channelB1, tenantB, businessB1, storefrontB1, adminB1],
    ] as const) {
      await admin.query(
        `INSERT INTO app_channels
           (id, tenant_id, business_id, storefront_id, channel_type, adapter_code, status, registered_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'storefront', 'dsams_nextjs', 'active', $5::uuid)`,
        [id, tenant, business, storefront, actor],
      );
      await admin.query(
        `INSERT INTO app_channel_placement_capabilities
           (tenant_id, business_id, channel_id, placement_type, enabled)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'dedicated_page', true),
                ($1::uuid, $2::uuid, $3::uuid, 'navigation_item', true)`,
        [tenant, business, id],
      );
    }
    for (const [id, tenant, business, installation, channel, actor] of [
      [placementA1, tenantA, businessA1, installationA1, channelA1, adminA1],
      [placementA2, tenantA, businessA2, installationA2, channelA2, adminA2],
      [placementB1, tenantB, businessB1, installationB1, channelB1, adminB1],
    ] as const) {
      await admin.query(
        `INSERT INTO app_placements
           (id, tenant_id, business_id, installation_id, channel_id, name, placement_type,
            status, version, public_config, internal_config, created_by, published_at, published_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Events page',
                 'dedicated_page', 'published', 1,
                 '{"path":"/events","title":"Events","description":"Approved event galleries"}'::jsonb,
                 '{"internalNote":"operator only note"}'::jsonb, $6::uuid, now(), $6::uuid)`,
        [id, tenant, business, installation, channel, actor],
      );
      await admin.query(
        `INSERT INTO app_placement_versions
           (tenant_id, business_id, placement_id, version, placement_type,
            public_config, internal_config, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 1, 'dedicated_page',
                 '{"path":"/events","title":"Events","description":"Approved event galleries"}'::jsonb,
                 '{"internalNote":"operator only note"}'::jsonb, $4::uuid)`,
        [tenant, business, id, actor],
      );
    }
    for (const [id, tenant, business, installation, actor] of [
      [categoryA1, tenantA, businessA1, installationA1, adminA1],
      [categoryA2, tenantA, businessA2, installationA2, adminA2],
      [categoryB1, tenantB, businessB1, installationB1, adminB1],
    ] as const) {
      await admin.query(
        `INSERT INTO moments_event_categories
           (id, tenant_id, business_id, installation_id, code, label, position, status, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'birthday', 'Birthday', 10, 'active', $5::uuid)`,
        [id, tenant, business, installation, actor],
      );
    }
    const eventRows: Array<[string, string, string, string, string, string, string, string, string, string, string]> = [
      [eventA1, tenantA, businessA1, installationA1, categoryA1, adminA1, "alpha-gala", "Alpha Gala", "Vincent", "2027-01-03", "public"],
      [eventA1Private, tenantA, businessA1, installationA1, categoryA1, adminA1, "alpha-private", "Alpha Private", "Vincent", "2027-01-04", "restricted"],
      [eventA1Draft, tenantA, businessA1, installationA1, categoryA1, adminA1, "alpha-draft", "Alpha Draft", "Vincent", "2027-01-05", "draft"],
      [eventA1Suspended, tenantA, businessA1, installationA1, categoryA1, adminA1, "alpha-suspended", "Alpha Suspended", "Vincent", "2027-01-06", "suspended"],
      [eventA2, tenantA, businessA2, installationA2, categoryA2, adminA2, "catering-showcase", "Catering Showcase", "Alpha Catering", "2027-02-01", "public"],
      [eventB1, tenantB, businessB1, installationB1, categoryB1, adminB1, "beta-moments", "Beta Moments", "Beta Bakery", "2027-03-01", "public"],
    ];
    for (const [id, tenant, business, installation, category, actor, slug, name, celebrant, date, mode] of eventRows) {
      await admin.query(
        `INSERT INTO moments_events
           (id, tenant_id, business_id, installation_id, category_id, name,
            celebrant_or_organizer, event_date, start_time, end_time, description,
            public_slug, status, upload_status, gallery_status, gallery_visibility, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6, $7, $8::date,
                 '18:00'::time, '22:00'::time, 'Public event description', $9,
                 $10, 'open', $11, $12, $13::uuid)`,
        [
          id,
          tenant,
          business,
          installation,
          category,
          name,
          celebrant,
          date,
          slug,
          mode === "suspended" ? "suspended" : "active",
          mode === "draft" ? "draft" : "published",
          mode === "restricted" ? "restricted" : "public",
          actor,
        ],
      );
    }
    for (const [id, tenant, business, installation, event, actor, token] of [
      [grantSeedA1, tenantA, businessA1, installationA1, eventA1, adminA1, "seed-token-a1-000000000000000001"],
      [grantSeedA2, tenantA, businessA2, installationA2, eventA2, adminA2, "seed-token-a2-000000000000000001"],
      [grantSeedB1, tenantB, businessB1, installationB1, eventB1, adminB1, "seed-token-b1-000000000000000001"],
    ] as const) {
      await admin.query(
        `INSERT INTO moments_upload_grants
           (id, tenant_id, business_id, installation_id, event_id, label, token_hash,
            purpose, status, expires_at, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Seed', $6,
                 'upload', 'active', now() + interval '30 days', $7::uuid)`,
        [id, tenant, business, installation, event, sha256Hex(token), actor],
      );
    }
    const sessionRows: Array<[string, string, string, string, string, string, string, string, string, string, number]> = [
      [
        sessionA1Jpeg,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        "idem-a1-jpeg-000001",
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Jpeg}.jpg`,
        "image/jpeg",
        "a1-jpeg.jpg",
        jpegBytes.length,
      ],
      [
        sessionA1Png,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        "idem-a1-png-0000001",
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Png}.png`,
        "image/png",
        "a1.png",
        pngBytes.length,
      ],
      [
        sessionA1Pending,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        "idem-a1-pending-001",
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Pending}.jpg`,
        "image/jpeg",
        "pending.jpg",
        pendingBytes.length,
      ],
      [
        sessionA2,
        tenantA,
        businessA2,
        installationA2,
        eventA2,
        grantSeedA2,
        "idem-a2-jpeg-000001",
        `${tenantA}/moments/${installationA2}/${eventA2}/${sessionA2}.jpg`,
        "image/jpeg",
        "a2.jpg",
        a2Bytes.length,
      ],
      [
        sessionB1,
        tenantB,
        businessB1,
        installationB1,
        eventB1,
        grantSeedB1,
        "idem-b1-jpeg-000001",
        `${tenantB}/moments/${installationB1}/${eventB1}/${sessionB1}.jpg`,
        "image/jpeg",
        "b1.jpg",
        b1Bytes.length,
      ],
    ];
    for (const [id, tenant, business, installation, event, grant, idem, objectKey, contentType, filename, byteSize] of sessionRows) {
      await admin.query(
        `INSERT INTO moments_upload_sessions
           (id, tenant_id, business_id, installation_id, event_id, upload_grant_id,
            idempotency_key, status, expected_content_type, expected_byte_size,
            bucket, object_key, original_filename, expires_at, completed_at)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
                 $7, 'completed', $8, $9::bigint, 'local-private-disposable', $10,
                 $11, now() + interval '1 day', now())`,
        [id, tenant, business, installation, event, grant, idem, contentType, byteSize, objectKey, filename],
      );
    }
    const mediaRows: Array<
      [string, string, string, string, string, string, string, string, string, string, string, string, number, number, number, string, string]
    > = [
      [
        mediaA1JpegId,
        "MOM-A1A1A1A1A1",
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        sessionA1Jpeg,
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Jpeg}.jpg`,
        "a1-jpeg.jpg",
        "image/jpeg",
        "approved",
        80,
        60,
        jpegBytes.length,
        "2027-01-03T19:00:00Z",
        "now()-interval '2 hours'",
      ],
      [
        mediaA1PngId,
        "MOM-B2B2B2B2B2",
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        sessionA1Png,
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Png}.png`,
        "a1.png",
        "image/png",
        "approved",
        40,
        30,
        pngBytes.length,
        "2027-01-03T19:05:00Z",
        "now()-interval '1 hour'",
      ],
      [
        mediaA1PendingId,
        "MOM-C3C3C3C3C3",
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        sessionA1Pending,
        `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Pending}.jpg`,
        "pending.jpg",
        "image/jpeg",
        "pending",
        20,
        20,
        pendingBytes.length,
        "2027-01-03T19:10:00Z",
        "now()",
      ],
      [
        mediaA2Id,
        "MOM-D4D4D4D4D4",
        tenantA,
        businessA2,
        installationA2,
        eventA2,
        grantSeedA2,
        sessionA2,
        `${tenantA}/moments/${installationA2}/${eventA2}/${sessionA2}.jpg`,
        "a2.jpg",
        "image/jpeg",
        "approved",
        50,
        40,
        a2Bytes.length,
        "2027-02-01T19:00:00Z",
        "now()-interval '1 hour'",
      ],
      [
        mediaB1Id,
        "MOM-E5E5E5E5E5",
        tenantB,
        businessB1,
        installationB1,
        eventB1,
        grantSeedB1,
        sessionB1,
        `${tenantB}/moments/${installationB1}/${eventB1}/${sessionB1}.jpg`,
        "b1.jpg",
        "image/jpeg",
        "approved",
        60,
        45,
        b1Bytes.length,
        "2027-03-01T19:00:00Z",
        "now()-interval '1 hour'",
      ],
    ];
    for (const row of mediaRows) {
      await admin.query(
        `INSERT INTO moments_media
           (id, public_reference, tenant_id, business_id, installation_id, event_id,
            upload_grant_id, upload_session_id, bucket, object_key, original_filename,
            content_type, byte_size, checksum_sha256, width, height,
            moderation_status, processing_status, retention_until, uploaded_at)
         VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
                 $7::uuid, $8::uuid, 'local-private-disposable', $9, $10,
                 $11, $12::bigint, $13, $14, $15,
                 $16, 'ready', now() + interval '30 days', ${row[16]})`,
        [
          row[0],
          row[1],
          row[2],
          row[3],
          row[4],
          row[5],
          row[6],
          row[7],
          row[8],
          row[9],
          row[10],
          row[14],
          null,
          row[12],
          row[13],
          row[11],
        ],
      );
    }
    for (const [mediaId, tenant, business, objectKey, byteSize] of [
      [mediaA1JpegId, tenantA, businessA1, `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Jpeg}.thumb.jpg`, thumbJpeg.length],
      [mediaA1PngId, tenantA, businessA1, `${tenantA}/moments/${installationA1}/${eventA1}/${sessionA1Png}.thumb.jpg`, thumbPng.length],
      [mediaA2Id, tenantA, businessA2, `${tenantA}/moments/${installationA2}/${eventA2}/${sessionA2}.thumb.jpg`, thumbA2.length],
      [mediaB1Id, tenantB, businessB1, `${tenantB}/moments/${installationB1}/${eventB1}/${sessionB1}.thumb.jpg`, thumbB1.length],
    ] as const) {
      await admin.query(
        `INSERT INTO moments_media_derivatives
           (tenant_id, business_id, media_id, kind, bucket, object_key, content_type, byte_size)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'thumbnail', 'local-private-disposable', $4, 'image/jpeg', $5::bigint)`,
        [tenant, business, mediaId, objectKey, byteSize],
      );
    }
    await admin.query("COMMIT");
    await admin.query("SET session_replication_role = origin");
  }

  const http = () => request(app.getHttpServer());

  async function setPlacementStatus(id: string, tenant: string, status: string) {
    await admin.query("BEGIN");
    await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenant]);
    await admin.query("UPDATE app_placements SET status = $2 WHERE id = $1::uuid", [id, status]);
    await admin.query("COMMIT");
  }

  function signedHeaders(
    label: string,
    method: "GET" | "POST",
    path: string,
    body: unknown = null,
  ) {
    const credential = credentials.get(label)!;
    signedCounter += 1;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = `w04${signedCounter.toString().padStart(13, "0")}`;
    const canonical = canonicalRequest({ method, path, timestamp, nonce, body });
    return {
      "x-storefront-key": credential.keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(credential.secret, canonical),
      "x-forwarded-for": "198.51.100.10",
    };
  }

  function signedGet(label: string, path: string) {
    const req = http().get(path);
    for (const [key, value] of Object.entries(signedHeaders(label, "GET", path, null))) {
      req.set(key, value);
    }
    return req;
  }

  function signedPost(label: string, path: string, body: unknown = null) {
    const req = http().post(path);
    for (const [key, value] of Object.entries(signedHeaders(label, "POST", path, body))) {
      req.set(key, value);
    }
    return body === null ? req : req.send(body as object);
  }

  it("serves signed public event discovery, event gallery, media and upload links for the channel", async () => {
    const events = await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200);
    expect(events.body).toMatchObject({ contractVersion: "v1" });
    expect(events.body.events).toHaveLength(1);
    const event = events.body.events[0];
    expect(event).toMatchObject({
      slug: "alpha-gala",
      name: "Alpha Gala",
      celebrantOrOrganizer: "Vincent",
      categoryLabel: "Birthday",
      eventDate: "2027-01-03",
      startTime: "18:00",
      endTime: "22:00",
      description: "Public event description",
      uploadAvailable: true,
      approvedMediaCount: 2,
      coverReference: "MOM-B2B2B2B2B2",
      coverContentType: "image/png",
      coverWidth: 40,
      coverHeight: 30,
    });
    const rawEvents = JSON.stringify(events.body);
    for (const forbidden of [
      tenantA,
      businessA1,
      installationA1,
      eventA1,
      mediaA1JpegId,
      mediaA1PngId,
      "local-private-disposable",
      "/moments/",
      "internalNote",
      "operator only note",
    ]) {
      expect(rawEvents).not.toContain(forbidden);
    }

    const detail = await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(200);
    expect(detail.body.contractVersion).toBe("v1");
    expect(detail.body.event).toMatchObject({
      slug: "alpha-gala",
      uploadAvailable: true,
      approvedMediaCount: 2,
      coverReference: "MOM-B2B2B2B2B2",
    });
    expect(detail.body.media.map((row: { reference: string }) => row.reference).sort()).toEqual([
      "MOM-A1A1A1A1A1",
      "MOM-B2B2B2B2B2",
    ]);
    const rawDetail = JSON.stringify(detail.body);
    expect(rawDetail).not.toContain("MOM-C3C3C3C3C3");
    expect(rawDetail).not.toContain(tenantA);
    expect(rawDetail).not.toContain("local-private-disposable");
    expect(rawDetail).not.toContain("object_key");

    const original = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=original",
    ).expect(200);
    expect(original.headers["content-type"]).toContain("image/jpeg");
    expect(original.headers["cache-control"]).toContain("no-store");
    expect(original.headers["x-content-type-options"]).toBe("nosniff");
    expect(original.body.equals(jpegBytes)).toBe(true);

    const thumbnail = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-B2B2B2B2B2/content?derivative=thumbnail",
    ).expect(200);
    expect(thumbnail.headers["content-type"]).toContain("image/jpeg");
    expect(thumbnail.body.equals(thumbPng)).toBe(true);

    await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-C3C3C3C3C3/content?derivative=thumbnail",
    ).expect(404);

    const link = await signedPost("sfA1", "/api/v1/storefront/moments/events/alpha-gala/upload-link").expect(201);
    expect(link.body.token).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(link.body.path).toBe(`/moments/upload/${link.body.token}`);
    expect(link.body.url).toBe(`https://bomi.example.test/moments/upload/${link.body.token}`);
    expect(link.body.qrSvg).toContain("<svg");
    expect(link.body.eventSlug).toBe("alpha-gala");
    expect(new Date(link.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const stored = await admin.query<{
      token_hash: string;
      created_by: string | null;
      label: string;
      event_id: string;
      status: string;
    }>(
      `SELECT token_hash, created_by, label, event_id, status
         FROM moments_upload_grants
        WHERE token_hash = $1`,
      [sha256Hex(link.body.token)],
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0]).toMatchObject({
      created_by: null,
      label: "Website upload entry",
      event_id: eventA1,
      status: "active",
    });
    const audit = await admin.query<{ actor_user_account_id: string | null; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'moments.upload_grant_issued'
          AND payload->>'source' = 'storefront_website_entry'`,
      [tenantA],
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]!.actor_user_account_id).toBeNull();
    expect(audit.rows[0]!.payload).toMatchObject({ publicSlug: "alpha-gala" });

    // The website-entry token works immediately with the existing public guest upload context.
    const publicContext = await http()
      .get(`/api/v1/moments/public/upload/${link.body.token}`)
      .expect(200);
    expect(publicContext.body).toMatchObject({
      eventName: "Alpha Gala",
      celebrantOrOrganizer: "Vincent",
      uploadMaxBytes: 2097152,
    });
  });

  it("enforces event status, gallery visibility/publication, upload access and moderation gating", async () => {
    await admin.query("UPDATE moments_events SET status = 'suspended' WHERE id = $1::uuid", [eventA1]);
    expect((await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200)).body.events).toEqual(
      [],
    );
    await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=thumbnail",
    ).expect(404);
    await signedPost("sfA1", "/api/v1/storefront/moments/events/alpha-gala/upload-link").expect(404);
    await admin.query("UPDATE moments_events SET status = 'active' WHERE id = $1::uuid", [eventA1]);

    await admin.query("UPDATE moments_events SET gallery_visibility = 'restricted' WHERE id = $1::uuid", [
      eventA1,
    ]);
    expect((await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200)).body.events).toEqual(
      [],
    );
    await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await admin.query("UPDATE moments_events SET gallery_visibility = 'public' WHERE id = $1::uuid", [
      eventA1,
    ]);
    await admin.query("UPDATE moments_events SET gallery_status = 'unpublished' WHERE id = $1::uuid", [
      eventA1,
    ]);
    await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await admin.query("UPDATE moments_events SET gallery_status = 'published' WHERE id = $1::uuid", [
      eventA1,
    ]);

    await admin.query("UPDATE moments_events SET upload_status = 'closed' WHERE id = $1::uuid", [eventA1]);
    const closedList = await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200);
    expect(closedList.body.events[0]).toMatchObject({ slug: "alpha-gala", uploadAvailable: false });
    const closedDetail = await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(200);
    expect(closedDetail.body.event.uploadAvailable).toBe(false);
    const closedLink = await signedPost(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/upload-link",
    ).expect(409);
    expect(closedLink.body.code).toBe("upload_closed");
    await admin.query("UPDATE moments_events SET upload_status = 'open' WHERE id = $1::uuid", [eventA1]);

    await admin.query("UPDATE moments_media SET moderation_status = 'hidden' WHERE id = $1::uuid", [
      mediaA1PngId,
    ]);
    const hiddenDetail = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala",
    ).expect(200);
    expect(hiddenDetail.body.media.map((row: { reference: string }) => row.reference)).toEqual([
      "MOM-A1A1A1A1A1",
    ]);
    expect(hiddenDetail.body.event).toMatchObject({
      approvedMediaCount: 1,
      coverReference: "MOM-A1A1A1A1A1",
    });
    await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-B2B2B2B2B2/content?derivative=original",
    ).expect(404);
    await admin.query("UPDATE moments_media SET moderation_status = 'approved' WHERE id = $1::uuid", [
      mediaA1PngId,
    ]);
    await admin.query("UPDATE moments_media SET moderation_status = 'rejected' WHERE id = $1::uuid", [
      mediaA1JpegId,
    ]);
    const rejectedDetail = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala",
    ).expect(200);
    expect(rejectedDetail.body.media.map((row: { reference: string }) => row.reference)).toEqual([
      "MOM-B2B2B2B2B2",
    ]);
    await admin.query("UPDATE moments_media SET moderation_status = 'approved' WHERE id = $1::uuid", [
      mediaA1JpegId,
    ]);
  });

  it("requires a published dedicated placement before exposing events/media/upload links", async () => {
    await admin.query("UPDATE app_placements SET status = 'suspended' WHERE id = $1::uuid", [placementA1]);
    expect((await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200)).body.events).toEqual(
      [],
    );
    await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=thumbnail",
    ).expect(404);
    await signedPost("sfA1", "/api/v1/storefront/moments/events/alpha-gala/upload-link").expect(404);

    await setPlacementStatus(placementA1, tenantA, "published");
    expect((await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200)).body.events).toHaveLength(
      1,
    );

    await setPlacementStatus(placementA1, tenantA, "unpublished");
    expect((await signedGet("sfA1", "/api/v1/storefront/moments/events").expect(200)).body.events).toEqual(
      [],
    );
    await signedGet("sfA1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await setPlacementStatus(placementA1, tenantA, "configured");
    await setPlacementStatus(placementA1, tenantA, "ready_for_publication");
    await setPlacementStatus(placementA1, tenantA, "published");
  });

  it("enforces signed authentication, channel/business/tenant isolation and fail-closed behaviour", async () => {
    await http().get("/api/v1/storefront/moments/events").expect(401);
    const path = "/api/v1/storefront/moments/events";
    const headers = signedHeaders("sfA1", "GET", path, null);
    await http()
      .get(path)
      .set({ ...headers, "x-storefront-signature": "0".repeat(64) })
      .expect(401);
    await http()
      .get(path)
      .set({
        ...headers,
        "x-storefront-nonce": `bad-${Date.now()}`,
        "x-storefront-timestamp": String(Math.floor(Date.now() / 1000)),
      })
      .expect(401);

    const a2Events = await signedGet("sfA2", path).expect(200);
    expect(a2Events.body.events.map((row: { slug: string }) => row.slug)).toEqual([
      "catering-showcase",
    ]);
    await signedGet("sfA2", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await signedGet(
      "sfA2",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=thumbnail",
    ).expect(404);
    await signedPost("sfA2", "/api/v1/storefront/moments/events/alpha-gala/upload-link").expect(404);

    const b1Events = await signedGet("sfB1", path).expect(200);
    expect(b1Events.body.events.map((row: { slug: string }) => row.slug)).toEqual(["beta-moments"]);
    await signedGet("sfA1", "/api/v1/storefront/moments/events/beta-moments").expect(404);
    await signedGet("sfB1", "/api/v1/storefront/moments/events/alpha-gala").expect(404);

    // Valid credential for a storefront with no App Hub channel/placement exposes nothing.
    const noChannel = await signedGet("sfA1b", path).expect(200);
    expect(noChannel.body.events).toEqual([]);
    await signedGet("sfA1b", "/api/v1/storefront/moments/events/alpha-gala").expect(404);
    await signedGet(
      "sfA1b",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=thumbnail",
    ).expect(404);
    await signedPost("sfA1b", "/api/v1/storefront/moments/events/alpha-gala/upload-link").expect(404);

    const a1Content = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/media/MOM-A1A1A1A1A1/content?derivative=original",
    ).expect(200);
    expect(a1Content.body.equals(jpegBytes)).toBe(true);
  });

  it("completes the end-to-end event -> storefront upload link -> guest upload -> moderation -> gallery journey", async () => {
    const image = await sharp({
      create: { width: 96, height: 64, channels: 3, background: { r: 35, g: 130, b: 150 } },
    })
      .jpeg()
      .toBuffer();
    const checksum = createHash("sha256").update(image).digest("hex");

    // 1) D Sams BFF receives an event-specific website-entry upload link.
    const link = await signedPost(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala/upload-link",
    ).expect(201);
    expect(link.body.url).toBe(`https://bomi.example.test/moments/upload/${link.body.token}`);
    expect(link.body.qrSvg).toContain("<svg");
    expect(link.body.path).toBe(`/moments/upload/${link.body.token}`);

    // 2) Guest opens the public BOMI upload context from that token (no account).
    const context = await http()
      .get(`/api/v1/moments/public/upload/${link.body.token}`)
      .expect(200);
    expect(context.body).toMatchObject({
      eventName: "Alpha Gala",
      celebrantOrOrganizer: "Vincent",
      uploadMaxBytes: 2097152,
    });

    // 3) Guest creates a session, uploads to the private key, and completes with verification.
    const intent = await http()
      .post(`/api/v1/moments/public/upload/${link.body.token}/sessions`)
      .set("x-forwarded-for", "203.0.113.44")
      .send({
        idempotencyKey: "wp04-journey-0000001",
        contentType: "image/jpeg",
        byteSize: image.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "celebration.jpg",
      })
      .expect(201);
    expect(intent.body).toMatchObject({ completed: false, duplicate: false });
    const sessionId = intent.body.uploadSessionId as string;
    const session = await admin.query<{ object_key: string; bucket: string }>(
      `SELECT object_key, bucket FROM moments_upload_sessions WHERE id = $1::uuid`,
      [sessionId],
    );
    expect(session.rows[0]!.bucket).toBe("local-private-disposable");
    expect(session.rows[0]!.object_key.startsWith(`${tenantA}/moments/${installationA1}/${eventA1}/`)).toBe(
      true,
    );
    await writeLocalMomentsObject({ objectKey: session.rows[0]!.object_key, bytes: image });

    const completed = await http()
      .post(`/api/v1/moments/public/upload/${link.body.token}/sessions/${sessionId}/complete`)
      .set("x-forwarded-for", "203.0.113.44")
      .send({ checksumSha256: checksum })
      .expect(200);
    expect(completed.body).toEqual({
      success: true,
      duplicate: false,
      status: "pending_moderation",
    });

    const media = await admin.query<{
      id: string;
      public_reference: string;
      moderation_status: string;
      processing_status: string;
      bucket: string;
      object_key: string;
      checksum_sha256: string;
    }>(
      `SELECT id, public_reference, moderation_status, processing_status, bucket, object_key, checksum_sha256
         FROM moments_media WHERE upload_session_id = $1::uuid`,
      [sessionId],
    );
    expect(media.rows).toHaveLength(1);
    const uploaded = media.rows[0]!;
    expect(uploaded).toMatchObject({
      moderation_status: "pending",
      processing_status: "ready",
      bucket: "local-private-disposable",
      checksum_sha256: checksum,
    });
    expect(uploaded.public_reference).toMatch(/^MOM-[A-F0-9]{10}$/);
    const derivative = await admin.query<{ object_key: string }>(
      `SELECT object_key FROM moments_media_derivatives WHERE media_id = $1::uuid AND kind = 'thumbnail'`,
      [uploaded.id],
    );
    expect(derivative.rows).toHaveLength(1);
    expect(existsSync(path.join(process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR!, derivative.rows[0]!.object_key))).toBe(
      true,
    );

    // 4) Pending guest media is not exposed through the D Sams storefront contract.
    const pendingDetail = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala",
    ).expect(200);
    expect(
      pendingDetail.body.media.some(
        (row: { reference: string }) => row.reference === uploaded.public_reference,
      ),
    ).toBe(false);
    await signedGet(
      "sfA1",
      `/api/v1/storefront/moments/events/alpha-gala/media/${uploaded.public_reference}/content?derivative=thumbnail`,
    ).expect(404);

    // 5) Manual moderation approval makes the approved photo visible and fetchable through BOMI.
    await admin.query("UPDATE moments_media SET moderation_status = 'approved' WHERE id = $1::uuid", [
      uploaded.id,
    ]);
    const approvedDetail = await signedGet(
      "sfA1",
      "/api/v1/storefront/moments/events/alpha-gala",
    ).expect(200);
    expect(
      approvedDetail.body.media.some(
        (row: { reference: string }) => row.reference === uploaded.public_reference,
      ),
    ).toBe(true);
    expect(approvedDetail.body.event.approvedMediaCount).toBe(3);
    const thumb = await signedGet(
      "sfA1",
      `/api/v1/storefront/moments/events/alpha-gala/media/${uploaded.public_reference}/content?derivative=thumbnail`,
    ).expect(200);
    expect(thumb.headers["content-type"]).toContain("image/jpeg");
    expect(thumb.headers["cache-control"]).toContain("no-store");
    expect(thumb.body.length).toBeGreaterThan(0);
    const original = await signedGet(
      "sfA1",
      `/api/v1/storefront/moments/events/alpha-gala/media/${uploaded.public_reference}/content?derivative=original`,
    ).expect(200);
    expect(original.body.equals(image)).toBe(true);
  });
});
