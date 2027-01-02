/**
 * BOMI App Hub WP05 — sharing, downloads, consent/removal, retention holds/purge and governance.
 * Disposable PostgreSQL + real NestJS HTTP + local private storage simulation + direct RLS.
 */
import { createHash, createHmac } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import sharp from "sharp";
import request from "supertest";
import { createServer } from "../src/main";
import { writeLocalMomentsObject, deleteMomentsObject } from "../src/modules/moments/application/moments-storage";
import { runMomentsRetentionOnce } from "../src/modules/moments/application/moments-retention";
import type { SessionQueryClient } from "../src/infrastructure/database/authorised-session";

const enabled = Boolean(
  process.env.DATABASE_URL_APP &&
    process.env.DATABASE_ADMIN_URL &&
    process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR &&
    process.env.DATABASE_URL_MAINTENANCE,
);
const describeDb = enabled ? describe : describe.skip;

const tenantA = "a7050001-0000-4000-8000-000000000001";
const tenantB = "b7050001-0000-4000-8000-000000000001";
const legalA = "a7050001-0000-4000-8000-000000000010";
const legalB = "b7050001-0000-4000-8000-000000000010";
const businessA1 = "a7050001-0000-4000-8000-0000000000a1";
const businessB1 = "b7050001-0000-4000-8000-0000000000b1";
const installationA1 = "a7050001-0000-4000-8000-0000000000c1";
const installationB1 = "b7050001-0000-4000-8000-0000000000c1";
const appId = "b0a00000-0000-4000-8000-000000000001";
const appVersionId = "b0a00000-0000-4000-8000-000000000011";

const adminA1 = "a7051001-0000-4000-8000-000000000001";
const eventsA1 = "a7051001-0000-4000-8000-000000000002";
const moderatorA1 = "a7051001-0000-4000-8000-000000000003";
const galleryA1 = "a7051001-0000-4000-8000-000000000004";
const downloadA1 = "a7051001-0000-4000-8000-000000000005";
const adminB1 = "b7051001-0000-4000-8000-000000000001";

const subjectAdminA1 = "a7052001-0000-4000-8000-000000000001";
const subjectEventsA1 = "a7052001-0000-4000-8000-000000000002";
const subjectModeratorA1 = "a7052001-0000-4000-8000-000000000003";
const subjectGalleryA1 = "a7052001-0000-4000-8000-000000000004";
const subjectDownloadA1 = "a7052001-0000-4000-8000-000000000005";
const subjectAdminB1 = "b7052001-0000-4000-8000-000000000001";

const subjectByUser: Record<string, string> = {
  [adminA1]: subjectAdminA1,
  [eventsA1]: subjectEventsA1,
  [moderatorA1]: subjectModeratorA1,
  [galleryA1]: subjectGalleryA1,
  [downloadA1]: subjectDownloadA1,
  [adminB1]: subjectAdminB1,
};

const ALL_MOMENTS_PERMISSIONS = [
  "moments.events.manage",
  "moments.media.moderate",
  "moments.gallery.manage",
  "moments.media.download",
] as const;

const categoryA1 = "a7050001-0000-4000-8000-0000000000f1";
const categoryB1 = "b7050001-0000-4000-8000-0000000000f1";
const eventA1 = "a7050001-0000-4000-8000-0000000001a1";
const eventA1Held = "a7050001-0000-4000-8000-0000000001a2";
const eventB1 = "b7050001-0000-4000-8000-0000000001a1";

const grantSeedA1 = "a7050001-0000-4000-8000-0000000001b1";
const grantExpiredA1 = "a7050001-0000-4000-8000-0000000001b2";
const grantHeldA1 = "a7050001-0000-4000-8000-0000000001b3";
const grantB1 = "b7050001-0000-4000-8000-0000000001b1";
const shareExpiredA1 = "a7050001-0000-4000-8000-0000000002b1";
const shareB1 = "b7050001-0000-4000-8000-0000000002b1";

const uploadTokenA1 = "wp05-upload-token-0000000000000000000001";
const grantExpiredToken = "wp05-expired-grant-token-0000000000000001";
const shareExpiredToken = "wp05-expired-share-token-0000000000000001";
const shareB1Token = "wp05-tenant-b-share-token-0000000000000001";

const sessionPrefix = "a7050001-0000-4000-8000-0000000005";
const sessionIds = {
  m1: `${sessionPrefix}01`,
  m2: `${sessionPrefix}02`,
  m3: `${sessionPrefix}03`,
  m4: `${sessionPrefix}04`,
  m5: `${sessionPrefix}05`,
  m6: `${sessionPrefix}06`,
  m7: `${sessionPrefix}07`,
  m8: `${sessionPrefix}08`,
  other: `${sessionPrefix}09`,
  b1: `b7050001-0000-4000-8000-000000000501`,
  expired: `${sessionPrefix}11`,
  failed: `${sessionPrefix}12`,
  active: `${sessionPrefix}13`,
};

const mediaIds = {
  m1: "a7050001-0000-4000-8000-0000000006a1",
  m2: "a7050001-0000-4000-8000-0000000006a2",
  m3: "a7050001-0000-4000-8000-0000000006a3",
  pending: "a7050001-0000-4000-8000-0000000006a4",
  hidden: "a7050001-0000-4000-8000-0000000006a5",
  removedOld: "a7050001-0000-4000-8000-0000000006a6",
  expired: "a7050001-0000-4000-8000-0000000006a7",
  mediaHeld: "a7050001-0000-4000-8000-0000000006a8",
  other: "a7050001-0000-4000-8000-0000000006a9",
  b1: "b7050001-0000-4000-8000-0000000006a1",
};

const refs = {
  m1: "MOM-A1A1A1A1A1",
  m2: "MOM-B2B2B2B2B2",
  m3: "MOM-C3C3C3C3C3",
  pending: "MOM-D4D4D4D4D4",
  hidden: "MOM-E5E5E5E5E5",
  removedOld: "MOM-F6F6F6F6F6",
  expired: "MOM-4444444444",
  mediaHeld: "MOM-3333333333",
  other: "MOM-1111111111",
  b1: "MOM-9999999999",
};

const objectKeys = {
  m1: `${tenantA}/moments/${installationA1}/${eventA1}/m1.jpg`,
  m2: `${tenantA}/moments/${installationA1}/${eventA1}/m2.png`,
  m3: `${tenantA}/moments/${installationA1}/${eventA1}/m3.jpg`,
  pending: `${tenantA}/moments/${installationA1}/${eventA1}/m4.jpg`,
  hidden: `${tenantA}/moments/${installationA1}/${eventA1}/m5.jpg`,
  removedOld: `${tenantA}/moments/${installationA1}/${eventA1}/m6.jpg`,
  expired: `${tenantA}/moments/${installationA1}/${eventA1}/m7.jpg`,
  mediaHeld: `${tenantA}/moments/${installationA1}/${eventA1}/m8.jpg`,
  other: `${tenantA}/moments/${installationA1}/${eventA1Held}/other.jpg`,
  b1: `${tenantB}/moments/${installationB1}/${eventB1}/b1.jpg`,
  expiredSession: `${tenantA}/moments/${installationA1}/${eventA1}/expired-session.jpg`,
  failedSession: `${tenantA}/moments/${installationA1}/${eventA1}/failed-session.jpg`,
  activeSession: `${tenantA}/moments/${installationA1}/${eventA1}/active-session.jpg`,
};

const secret = process.env.SUPABASE_JWT_SECRET ?? "app-hub-wp05-test-secret";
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

function authHeaders(userId: string, tenantId: string) {
  return {
    authorization: `Bearer ${jwt(subjectByUser[userId]!)}`,
    "x-tenant-id": tenantId,
  };
}

function sha256Hex(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function localFile(objectKey: string): string {
  return path.join(process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR!, objectKey);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseBinary(res: any, callback: (error: Error | null, body?: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on("data", (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  res.on("end", () => callback(null, Buffer.concat(chunks)));
  res.on("error", (error: Error) => callback(error));
}

function extractZipNames(zip: Buffer): string[] {
  const names: string[] = [];
  const signature = Buffer.from([0x50, 0x4b, 0x01, 0x02]);
  let offset = zip.indexOf(signature);
  while (offset >= 0 && offset + 46 <= zip.length) {
    const nameLength = zip.readUInt16LE(offset + 28);
    names.push(zip.subarray(offset + 46, offset + 46 + nameLength).toString("utf8"));
    offset = zip.indexOf(signature, offset + 46 + nameLength);
  }
  return names;
}

describeDb("BOMI Moments WP05 — sharing, downloads, consent/removal, retention and governance", () => {
  let app: INestApplication;
  let admin: Client;
  let maintenance: Client;
  let jpeg: Buffer;
  let png: Buffer;

  let viewToken = "";
  let viewGrantId = "";
  let downloadToken = "";
  let downloadGrantId = "";

  jest.setTimeout(240_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.MOMENTS_PUBLIC_BASE_URL ??= "https://bomi.example.test";
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;

    jpeg = await sharp({
      create: { width: 80, height: 60, channels: 3, background: { r: 205, g: 95, b: 50 } },
    })
      .jpeg()
      .toBuffer();
    png = await sharp({
      create: { width: 40, height: 30, channels: 4, background: { r: 20, g: 120, b: 200, alpha: 1 } },
    })
      .png()
      .toBuffer();

    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    maintenance = new Client({ connectionString: process.env.DATABASE_URL_MAINTENANCE });
    await maintenance.connect();
    await seed();
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    await maintenance?.end().catch(() => undefined);
  });

  async function seedMedia(
    mediaId: string,
    ref: string,
    tenantId: string,
    businessId: string,
    installationId: string,
    eventId: string,
    sessionId: string,
    objectKey: string,
    contentType: "image/jpeg" | "image/png",
    bytes: Buffer,
    moderationStatus: string,
    options: {
      retentionUntilSql?: string;
      updatedAtSql?: string;
      retentionHold?: boolean;
      retentionHoldReason?: string | null;
    } = {},
  ) {
    const uploadGrantId =
      eventId === eventB1 ? grantB1 : eventId === eventA1Held ? grantHeldA1 : grantSeedA1;
    await admin.query(
      `INSERT INTO moments_upload_sessions
         (id, tenant_id, business_id, installation_id, event_id, upload_grant_id,
          idempotency_key, status, expected_content_type, expected_byte_size,
          bucket, object_key, original_filename, expires_at, completed_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
               $7, 'completed', $8, $9::bigint, 'local-private-disposable', $10,
               $11, now() + interval '1 day', now())`,
      [
        sessionId,
        tenantId,
        businessId,
        installationId,
        eventId,
        uploadGrantId,
        `seed-${sessionId.slice(-8)}-${mediaId.slice(-4)}`,
        contentType,
        bytes.length,
        objectKey,
        `${ref}.jpg`,
      ],
    );
    await admin.query(
      `INSERT INTO moments_media
         (id, public_reference, tenant_id, business_id, installation_id, event_id,
          upload_grant_id, upload_session_id, bucket, object_key, original_filename,
          content_type, byte_size, width, height, moderation_status, processing_status,
          retention_until, updated_at, retention_hold, retention_hold_reason)
       VALUES ($1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid,
               $7::uuid, $8::uuid, 'local-private-disposable', $9, $10,
               $11, $12::bigint, 80, 60, $13, 'ready',
               ${options.retentionUntilSql ?? "now() + interval '30 days'"},
               ${options.updatedAtSql ?? "now()"}, $14, $15)`,
      [
        mediaId,
        ref,
        tenantId,
        businessId,
        installationId,
        eventId,
        uploadGrantId,
        sessionId,
        objectKey,
        `${ref}.${contentType === "image/png" ? "png" : "jpg"}`,
        contentType,
        bytes.length,
        moderationStatus,
        options.retentionHold === true,
        options.retentionHoldReason ?? null,
      ],
    );
    const thumbKey = objectKey.replace(/\.[^.]+$/, ".thumb.jpg");
    await admin.query(
      `INSERT INTO moments_media_derivatives
         (tenant_id, business_id, media_id, kind, bucket, object_key, content_type,
          byte_size, width, height)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'thumbnail', 'local-private-disposable',
               $4, 'image/jpeg', $5::bigint, 40, 30)`,
      [tenantId, businessId, mediaId, thumbKey, jpeg.length],
    );
    await writeLocalMomentsObject({ objectKey, bytes });
    await writeLocalMomentsObject({ objectKey: thumbKey, bytes: jpeg });
  }

  async function seed() {
    const permissions = await admin.query<{ id: string; code: string }>(
      `SELECT id, code FROM permissions WHERE code = ANY($1::text[])`,
      [[...ALL_MOMENTS_PERMISSIONS]],
    );
    const permissionIds = new Map(permissions.rows.map((row) => [row.code, row.id]));

    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
         ($1, 'Moments WP05 Tenant A', 'active'), ($2, 'Moments WP05 Tenant B', 'active')`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $7, 'active'), ($2, $8, 'active'), ($3, $9, 'active'), ($4, $10, 'active'),
         ($5, $11, 'active'), ($6, $12, 'active')`,
      [
        adminA1,
        eventsA1,
        moderatorA1,
        galleryA1,
        downloadA1,
        adminB1,
        subjectAdminA1,
        subjectEventsA1,
        subjectModeratorA1,
        subjectGalleryA1,
        subjectDownloadA1,
        subjectAdminB1,
      ],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'), ($1, $4, 'active'), ($1, $5, 'active'), ($1, $6, 'active'),
         ($1, $7, 'active'), ($2, $8, 'active')`,
      [tenantA, tenantB, adminA1, eventsA1, moderatorA1, galleryA1, downloadA1, adminB1],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'Moments WP05 Tenant A Ltd', 'active', $3),
         ($4, $5, 'Moments WP05 Tenant B Ltd', 'active', $6)`,
      [legalA, tenantA, adminA1, legalB, tenantB, adminB1],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Moments', 'active', $4),
         ($5, $6, $7, 'Beta Moments', 'active', $8)`,
      [businessA1, tenantA, legalA, adminA1, businessB1, tenantB, legalB, adminB1],
    );
    await admin.query(
      `INSERT INTO app_installations
         (id, tenant_id, business_id, app_id, app_version_id, installed_version, status, installed_by)
       VALUES
         ($1, $2, $3, $5, $6, '1.0.0', 'active', $4),
         ($7, $8, $9, $5, $6, '1.0.0', 'active', $10)`,
      [
        installationA1,
        tenantA,
        businessA1,
        adminA1,
        appId,
        appVersionId,
        installationB1,
        tenantB,
        businessB1,
        adminB1,
      ],
    );
    for (const [tenantId, businessId, installationId, actor] of [
      [tenantA, businessA1, installationA1, adminA1],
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
    const grant = async (
      tenantId: string,
      actorId: string,
      businessId: string,
      codes: readonly string[],
    ) => {
      for (const code of codes) {
        const permissionId = permissionIds.get(code);
        if (!permissionId) throw new Error(`Missing permission ${code}`);
        await admin.query(
          `INSERT INTO moments_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'business', $4::uuid, 'active', $2::uuid)`,
          [tenantId, actorId, permissionId, businessId],
        );
      }
    };
    await grant(tenantA, adminA1, businessA1, ALL_MOMENTS_PERMISSIONS);
    await grant(tenantA, eventsA1, businessA1, ["moments.events.manage"]);
    await grant(tenantA, moderatorA1, businessA1, ["moments.media.moderate"]);
    await grant(tenantA, galleryA1, businessA1, ["moments.gallery.manage"]);
    await grant(tenantA, downloadA1, businessA1, ["moments.media.download"]);
    await grant(tenantB, adminB1, businessB1, ALL_MOMENTS_PERMISSIONS);

    await admin.query(
      `INSERT INTO moments_event_categories
         (id, tenant_id, business_id, installation_id, code, label, position, status, created_by)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'birthday', 'Birthday', 10, 'active', $5::uuid),
         ($6::uuid, $7::uuid, $8::uuid, $9::uuid, 'birthday', 'Birthday', 10, 'active', $10::uuid)`,
      [
        categoryA1,
        tenantA,
        businessA1,
        installationA1,
        adminA1,
        categoryB1,
        tenantB,
        businessB1,
        installationB1,
        adminB1,
      ],
    );
    await admin.query(
      `INSERT INTO moments_events
         (id, tenant_id, business_id, installation_id, category_id, name,
          celebrant_or_organizer, event_date, start_time, end_time, description,
          public_slug, status, upload_status, gallery_status, gallery_visibility,
          created_by, retention_hold, retention_hold_reason)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Alpha Gala',
          'Vincent', '2027-01-03', '18:00', '22:00', 'Public event description',
          'alpha-gala', 'active', 'open', 'published', 'public', $6::uuid, false, NULL),
         ($7::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Held Event',
          'Vincent', '2027-01-04', '18:00', '22:00', 'Held event description',
          'alpha-held', 'active', 'open', 'published', 'public', $6::uuid, true, 'Legal hold event'),
         ($8::uuid, $9::uuid, $10::uuid, $11::uuid, $12::uuid, 'Beta Event',
          'Beta Host', '2027-02-03', '18:00', '22:00', 'Beta event description',
          'beta-event', 'active', 'open', 'published', 'public', $13::uuid, false, NULL)`,
      [
        eventA1,
        tenantA,
        businessA1,
        installationA1,
        categoryA1,
        adminA1,
        eventA1Held,
        eventB1,
        tenantB,
        businessB1,
        installationB1,
        categoryB1,
        adminB1,
      ],
    );
    await admin.query(
      `INSERT INTO moments_upload_grants
         (id, tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES
         ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Seed upload', $7,
          'upload', 'active', now() + interval '30 days', $6::uuid),
         ($8::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Expired upload', $9,
          'upload', 'active', now() - interval '40 days', $6::uuid),
         ($10::uuid, $2::uuid, $3::uuid, $4::uuid, $11::uuid, 'Held event upload', $12,
          'upload', 'active', now() + interval '30 days', $6::uuid)`,
      [
        grantSeedA1,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        adminA1,
        sha256Hex(uploadTokenA1),
        grantExpiredA1,
        sha256Hex(grantExpiredToken),
        grantHeldA1,
        eventA1Held,
        sha256Hex("wp05-held-upload-token-0000000000000000000000001"),
      ],
    );
    await admin.query(
      `INSERT INTO moments_upload_grants
         (id, tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Beta seed upload', $7,
               'upload', 'active', now() + interval '30 days', $6::uuid)`,
      [
        grantB1,
        tenantB,
        businessB1,
        installationB1,
        eventB1,
        adminB1,
        sha256Hex("wp05-beta-upload-token-0000000000000000000000001"),
      ],
    );
    await seedMedia(mediaIds.m1, refs.m1, tenantA, businessA1, installationA1, eventA1, sessionIds.m1, objectKeys.m1, "image/jpeg", jpeg, "approved");
    await seedMedia(mediaIds.m2, refs.m2, tenantA, businessA1, installationA1, eventA1, sessionIds.m2, objectKeys.m2, "image/png", png, "approved");
    await seedMedia(mediaIds.m3, refs.m3, tenantA, businessA1, installationA1, eventA1, sessionIds.m3, objectKeys.m3, "image/jpeg", jpeg, "approved");
    await seedMedia(mediaIds.pending, refs.pending, tenantA, businessA1, installationA1, eventA1, sessionIds.m4, objectKeys.pending, "image/jpeg", jpeg, "pending");
    await seedMedia(mediaIds.hidden, refs.hidden, tenantA, businessA1, installationA1, eventA1, sessionIds.m5, objectKeys.hidden, "image/jpeg", jpeg, "hidden");
    await seedMedia(mediaIds.removedOld, refs.removedOld, tenantA, businessA1, installationA1, eventA1, sessionIds.m6, objectKeys.removedOld, "image/jpeg", jpeg, "removed", { updatedAtSql: "now() - interval '2 days'" });
    await seedMedia(mediaIds.expired, refs.expired, tenantA, businessA1, installationA1, eventA1, sessionIds.m7, objectKeys.expired, "image/jpeg", jpeg, "approved", { retentionUntilSql: "now() - interval '1 day'" });
    await seedMedia(mediaIds.mediaHeld, refs.mediaHeld, tenantA, businessA1, installationA1, eventA1, sessionIds.m8, objectKeys.mediaHeld, "image/jpeg", jpeg, "approved", { retentionUntilSql: "now() - interval '1 day'", retentionHold: true, retentionHoldReason: "Legal hold media" });
    await seedMedia(mediaIds.other, refs.other, tenantA, businessA1, installationA1, eventA1Held, sessionIds.other, objectKeys.other, "image/jpeg", jpeg, "approved", { retentionUntilSql: "now() - interval '1 day'" });
    await seedMedia(mediaIds.b1, refs.b1, tenantB, businessB1, installationB1, eventB1, sessionIds.b1, objectKeys.b1, "image/jpeg", jpeg, "approved");
    // Seed an active/downloadable share grant in tenant B for RLS isolation checks.
    await admin.query(
      `INSERT INTO moments_share_grants
         (id, tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Beta share', $7,
               'gallery_download', 'active', now() + interval '2 days', $6::uuid)`,
      [
        shareB1,
        tenantB,
        businessB1,
        installationB1,
        eventB1,
        adminB1,
        sha256Hex(shareB1Token),
      ],
    );
    await admin.query(
      `INSERT INTO moments_share_grants
         (id, tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, 'Expired share', $7,
               'gallery_view', 'active', now() - interval '40 days', $6::uuid)`,
      [
        shareExpiredA1,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        adminA1,
        sha256Hex(shareExpiredToken),
      ],
    );
    await admin.query(
      `INSERT INTO moments_upload_sessions
         (id, tenant_id, business_id, installation_id, event_id, upload_grant_id,
          idempotency_key, status, expected_content_type, expected_byte_size,
          bucket, object_key, original_filename, expires_at, created_at, failed_reason)
       VALUES
         ($1::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid, 'wp05-expired-session-01',
          'pending', 'image/jpeg', 100, 'local-private-disposable', $9, 'expired.jpg',
          now() - interval '2 days', now() - interval '3 days', NULL),
         ($2::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid, 'wp05-failed-session-001',
          'failed', 'image/jpeg', 100, 'local-private-disposable', $10, 'failed.jpg',
          now() - interval '2 days', now() - interval '3 days', 'invalid_image'),
         ($3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid, 'wp05-active-session-001',
          'pending', 'image/jpeg', 100, 'local-private-disposable', $11, 'active.jpg',
          now() + interval '1 day', now(), NULL)`,
      [
        sessionIds.expired,
        sessionIds.failed,
        sessionIds.active,
        tenantA,
        businessA1,
        installationA1,
        eventA1,
        grantSeedA1,
        objectKeys.expiredSession,
        objectKeys.failedSession,
        objectKeys.activeSession,
      ],
    );
    for (const key of [objectKeys.expiredSession, objectKeys.failedSession, objectKeys.activeSession]) {
      await writeLocalMomentsObject({ objectKey: key, bytes: jpeg });
    }
    await admin.query(
      `INSERT INTO moments_rate_limit_counters (bucket_key, window_start, hit_count) VALUES
         ('wp05:old-counter', now() - interval '40 days', 5),
         ('wp05:recent-counter', now(), 2)`,
    );
    await admin.query("COMMIT");
    await admin.query("SET session_replication_role = origin");
  }

  const http = () => request(app.getHttpServer());

  function maintenanceClient(): SessionQueryClient {
    return {
      async query<Row extends Record<string, unknown> = Record<string, unknown>>(
        sql: string,
        params?: readonly unknown[],
      ) {
        const result = await maintenance.query(sql, [...(params ?? [])]);
        return { rows: result.rows as Row[], rowCount: result.rowCount };
      },
    };
  }

  it("creates, lists, revokes and enforces restricted share links with hashed credentials", async () => {
    const forbidden = await http()
      .post(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ purpose: "gallery_view" });
    expect(forbidden.status).toBe(403);

    const publicFirst = await http()
      .post(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(adminA1, tenantA))
      .send({ purpose: "gallery_view" });
    expect(publicFirst.status).toBe(409);
    expect(publicFirst.body.code).toBe("gallery_not_restricted");

    const restricted = await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "restricted" });
    expect(restricted.status).toBe(200);

    const viewGrant = await http()
      .post(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ label: "Celebrant view", purpose: "gallery_view", expiresInHours: 48 })
      .expect(201);
    viewToken = viewGrant.body.token;
    viewGrantId = viewGrant.body.grant.id;
    expect(viewToken).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(viewGrant.body.grant).toMatchObject({
      label: "Celebrant view",
      purpose: "gallery_view",
      status: "active",
    });
    expect(viewGrant.body.shareUrl).toBe(`https://bomi.example.test/moments/share/${viewToken}`);
    expect(viewGrant.body.qrSvg).toContain("<svg");

    const downloadGrant = await http()
      .post(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(adminA1, tenantA))
      .send({ label: "Celebrant download", purpose: "gallery_download", expiresInHours: 72 })
      .expect(201);
    downloadToken = downloadGrant.body.token;
    downloadGrantId = downloadGrant.body.grant.id;

    const stored = await admin.query<{ token_hash: string; purpose: string }>(
      `SELECT token_hash, purpose FROM moments_share_grants WHERE id = $1::uuid`,
      [viewGrantId],
    );
    expect(stored.rows[0]).toEqual({ token_hash: sha256Hex(viewToken), purpose: "gallery_view" });
    const plaintextLeak = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_share_grants
        WHERE token_hash = $1 OR label LIKE '%' || $1 || '%'`,
      [viewToken],
    );
    expect(Number(plaintextLeak.rows[0]!.count)).toBe(0);
    const auditCreated = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'moments.share_grant_issued'
          AND object_id = $2::uuid`,
      [tenantA, viewGrantId],
    );
    expect(auditCreated.rows).toHaveLength(1);
    expect(JSON.stringify(auditCreated.rows[0]!.payload)).not.toContain(viewToken);

    const listed = await http()
      .get(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(listed.body).toHaveLength(3);
    expect(JSON.stringify(listed.body)).not.toContain(viewToken);
    expect(JSON.stringify(listed.body)).not.toContain(downloadToken);

    // Restricted visibility is distinct from public and private, and share tokens never expose restricted through public routes.
    const publicGalleryHidden = await http().get("/api/v1/moments/public/galleries/alpha-gala");
    expect(publicGalleryHidden.status).toBe(404);

    const shareGallery = await http()
      .get(`/api/v1/moments/public/shares/${viewToken}`)
      .expect(200);
    expect(shareGallery.body).toMatchObject({
      eventSlug: "alpha-gala",
      purpose: "gallery_view",
      canDownload: false,
    });
    expect(shareGallery.body.event).toMatchObject({ name: "Alpha Gala", celebrantOrOrganizer: "Vincent" });
    const shareRefs = shareGallery.body.media.map((item: { reference: string }) => item.reference);
    expect(shareRefs).toContain(refs.m1);
    expect(shareRefs).toContain(refs.m2);
    expect(shareRefs).not.toContain(refs.pending);
    expect(shareRefs).not.toContain(refs.hidden);
    expect(shareRefs).not.toContain(refs.removedOld);
    expect(shareRefs).not.toContain(refs.other);
    const rawShare = JSON.stringify(shareGallery.body);
    for (const forbiddenValue of [tenantA, businessA1, eventA1, "local-private-disposable", objectKeys.m1, "m1.jpg"]) {
      expect(rawShare).not.toContain(forbiddenValue);
    }

    const sharedThumb = await http()
      .get(`/api/v1/moments/public/shares/${viewToken}/media/${refs.m2}/content?derivative=thumbnail`)
      .expect(200);
    expect(sharedThumb.headers["content-type"]).toContain("image/jpeg");
    expect(sharedThumb.headers["cache-control"]).toContain("no-store");
    expect(sharedThumb.headers["x-content-type-options"]).toBe("nosniff");
    await http()
      .get(`/api/v1/moments/public/shares/${viewToken}/media/${refs.pending}/content?derivative=thumbnail`)
      .expect(404);
    await http()
      .get(`/api/v1/moments/public/shares/${viewToken}/media/${refs.other}/content?derivative=original`)
      .expect(404);

    // View-only share can view but cannot download.
    const viewOnlyDownload = await http().get(
      `/api/v1/moments/public/shares/${viewToken}/media/${refs.m1}/download`,
    );
    expect(viewOnlyDownload.status).toBe(403);
    expect(viewOnlyDownload.body.code).toBe("download_not_allowed");
    const viewOnlyZip = await http().get(`/api/v1/moments/public/shares/${viewToken}/download`);
    expect(viewOnlyZip.status).toBe(403);

    const downloadMedia = await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.m1}/download`)
      .expect(200);
    expect(downloadMedia.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(downloadMedia.body).equals(jpeg)).toBe(true);
    const pendingDownload = await http().get(
      `/api/v1/moments/public/shares/${downloadToken}/media/${refs.pending}/download`,
    );
    expect(pendingDownload.status).toBe(404);
    const zip = await http().get(`/api/v1/moments/public/shares/${downloadToken}/download`).buffer(true).parse(parseBinary).expect(200);
    expect(zip.headers["content-type"]).toContain("application/zip");
    const zipBuffer = Buffer.from(zip.body);
    expect(zipBuffer.subarray(0, 2).toString("utf8")).toBe("PK");
    const zipNames = extractZipNames(zipBuffer);
    expect(zipNames).toContain(`${refs.m1}.jpg`);
    expect(zipNames).toContain(`${refs.m2}.png`);
    expect(zipNames).not.toContain(`${refs.pending}.jpg`);

    const shareDownloads = await admin.query<{
      context: string;
      kind: string;
      outcome: string;
      share_grant_id: string | null;
      actor_user_account_id: string | null;
      media_reference: string | null;
      media_count: number;
    }>(
      `SELECT context, kind, outcome, share_grant_id, actor_user_account_id, media_reference, media_count
         FROM moments_download_events
        WHERE tenant_id = $1::uuid AND context = 'share'
        ORDER BY created_at, id`,
      [tenantA],
    );
    expect(shareDownloads.rows.some((row) => row.outcome === "denied" && row.share_grant_id === viewGrantId)).toBe(true);
    expect(
      shareDownloads.rows.some(
        (row) =>
          row.outcome === "allowed" &&
          row.kind === "individual" &&
          row.share_grant_id === downloadGrantId &&
          row.media_reference === refs.m1 &&
          row.actor_user_account_id === null,
      ),
    ).toBe(true);
    expect(
      shareDownloads.rows.some(
        (row) => row.outcome === "allowed" && row.kind === "bulk" && row.share_grant_id === downloadGrantId,
      ),
    ).toBe(true);

    // Expired grant fails closed.
    await http().get(`/api/v1/moments/public/shares/${shareExpiredToken}`).expect(404);

    // Visibility changes: public hides share links, private hides both, restricted restores.
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/alpha-gala`).expect(200);
    await http().get(`/api/v1/moments/public/shares/${viewToken}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "private" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/alpha-gala`).expect(404);
    await http().get(`/api/v1/moments/public/shares/${viewToken}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "restricted" })
      .expect(200);

    // Suspended event hides shared gallery and download.
    await http()
      .post(`/api/v1/moments/events/${eventA1}/suspend`)
      .set(authHeaders(adminA1, tenantA))
      .send({})
      .expect(200);
    await http().get(`/api/v1/moments/public/shares/${viewToken}`).expect(404);
    await http().get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.m1}/download`).expect(404);
    await http()
      .post(`/api/v1/moments/events/${eventA1}/reactivate`)
      .set(authHeaders(adminA1, tenantA))
      .send({})
      .expect(200);

    // Revoke view-only link: access stops immediately, underlying event/media remain.
    const revoked = await http()
      .post(`/api/v1/moments/share-grants/${viewGrantId}/revoke`)
      .set(authHeaders(galleryA1, tenantA))
      .send({})
      .expect(200);
    expect(revoked.body).toMatchObject({ status: "revoked", purpose: "gallery_view" });
    await http().get(`/api/v1/moments/public/shares/${viewToken}`).expect(404);
    await http().get(`/api/v1/moments/public/shares/${viewToken}/media/${refs.m1}/content?derivative=thumbnail`).expect(404);
    const stillThere = await admin.query<{ media_count: number; event_status: string }>(
      `SELECT (SELECT count(*)::int FROM moments_media WHERE event_id = $1::uuid) AS media_count,
              (SELECT status FROM moments_events WHERE id = $1::uuid) AS event_status`,
      [eventA1],
    );
    expect(stillThere.rows[0]!.media_count).toBeGreaterThan(0);
    expect(stillThere.rows[0]!.event_status).toBe("active");
    const auditRevoked = await admin.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1::uuid
         AND action = 'moments.share_grant_revoked' AND object_id = $2::uuid`,
      [tenantA, viewGrantId],
    );
    expect(auditRevoked.rows).toHaveLength(1);
  });

  it("supports authorised public and operator downloads with archive limits and audit outcomes", async () => {
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public" })
      .expect(200);

    const publicMedia = await http()
      .get(`/api/v1/moments/public/galleries/alpha-gala/media/${refs.m1}/download`)
      .expect(200);
    expect(publicMedia.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(publicMedia.body).equals(jpeg)).toBe(true);
    await http()
      .get(`/api/v1/moments/public/galleries/alpha-gala/media/${refs.pending}/download`)
      .expect(404);
    const publicZip = await http().get("/api/v1/moments/public/galleries/alpha-gala/download").buffer(true).parse(parseBinary).expect(200);
    expect(publicZip.headers["content-type"]).toContain("application/zip");
    const publicZipNames = extractZipNames(Buffer.from(publicZip.body));
    expect(publicZipNames).toContain(`${refs.m1}.jpg`);
    expect(publicZipNames).not.toContain(`${refs.pending}.jpg`);

    const publicEvents = await admin.query<{ outcome: string; context: string; actor_user_account_id: string | null }>(
      `SELECT outcome, context, actor_user_account_id FROM moments_download_events
        WHERE tenant_id = $1::uuid AND context = 'public_gallery' ORDER BY created_at, id`,
      [tenantA],
    );
    expect(publicEvents.rows.some((row) => row.outcome === "allowed" && row.actor_user_account_id === null)).toBe(true);
    expect(publicEvents.rows.some((row) => row.outcome === "denied")).toBe(true);

    const operatorMedia = await http()
      .get(`/api/v1/moments/media/${mediaIds.m2}/download`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(operatorMedia.headers["content-disposition"]).toContain("attachment");
    expect(Buffer.from(operatorMedia.body).equals(png)).toBe(true);
    const operatorZip = await http()
      .get(`/api/v1/moments/events/${eventA1}/download`)
      .set(authHeaders(adminA1, tenantA))
      .buffer(true)
      .parse(parseBinary)
      .expect(200);
    expect(operatorZip.headers["content-type"]).toContain("application/zip");
    expect(extractZipNames(Buffer.from(operatorZip.body))).toContain(`${refs.m2}.png`);

    const deniedPermission = await http()
      .get(`/api/v1/moments/media/${mediaIds.m2}/download`)
      .set(authHeaders(eventsA1, tenantA));
    expect(deniedPermission.status).toBe(403);
    const deniedPending = await http()
      .get(`/api/v1/moments/media/${mediaIds.pending}/download`)
      .set(authHeaders(downloadA1, tenantA));
    expect(deniedPending.status).toBe(409);
    expect(deniedPending.body.code).toBe("media_not_downloadable");
    const crossBusiness = await http()
      .get(`/api/v1/moments/media/${mediaIds.m2}/download`)
      .set(authHeaders(adminB1, tenantB));
    expect(crossBusiness.status).toBe(404);

    const operatorEvents = await admin.query<{
      outcome: string;
      kind: string;
      actor_user_account_id: string | null;
      media_count: number;
    }>(
      `SELECT outcome, kind, actor_user_account_id, media_count FROM moments_download_events
        WHERE tenant_id = $1::uuid AND context = 'operator' ORDER BY created_at, id`,
      [tenantA],
    );
    expect(
      operatorEvents.rows.some(
        (row) => row.outcome === "allowed" && row.kind === "individual" && row.actor_user_account_id === adminA1,
      ),
    ).toBe(true);
    expect(
      operatorEvents.rows.some((row) => row.outcome === "allowed" && row.kind === "bulk" && row.media_count > 0),
    ).toBe(true);
    expect(operatorEvents.rows.some((row) => row.outcome === "denied")).toBe(true);
    const auditDownload = await admin.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1::uuid AND action = 'moments.media_downloaded'`,
      [tenantA],
    );
    expect(auditDownload.rows.length).toBeGreaterThanOrEqual(2);
  });

  it("records versioned consent and resolves privacy/removal requests with immediate effect", async () => {
    const context = await http()
      .get(`/api/v1/moments/public/upload/${uploadTokenA1}`)
      .expect(200);
    expect(context.body).toMatchObject({
      eventName: "Alpha Gala",
      eventSlug: "alpha-gala",
      consentNoticeVersion: "2027-01-02.v1",
      removalRequestUrl: "/moments/remove",
      retentionDays: 30,
    });
    expect(context.body.consentNoticeTitle).toContain("Before you share");
    expect(context.body.consentNoticeText).toContain("privacy notice");

    const noConsent = await http()
      .post(`/api/v1/moments/public/upload/${uploadTokenA1}/sessions`)
      .set("x-forwarded-for", "203.0.113.70")
      .send({
        idempotencyKey: "wp05-consent-missing-01",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        filename: "consent.jpg",
      });
    expect(noConsent.status).toBe(400);
    const wrongVersion = await http()
      .post(`/api/v1/moments/public/upload/${uploadTokenA1}/sessions`)
      .set("x-forwarded-for", "203.0.113.70")
      .send({
        idempotencyKey: "wp05-consent-wrong-01",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        filename: "consent.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2026-01-01.v0",
      });
    expect(wrongVersion.status).toBe(400);
    expect(wrongVersion.body.code).toBe("consent_version_mismatch");

    const intent = await http()
      .post(`/api/v1/moments/public/upload/${uploadTokenA1}/sessions`)
      .set("x-forwarded-for", "203.0.113.70")
      .send({
        idempotencyKey: "wp05-consent-valid-001",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        filename: "consent.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      })
      .expect(201);
    const sessionId = intent.body.uploadSessionId as string;
    const consentRows = await admin.query<{
      notice_version: string;
      consent_granted: boolean;
      captured_at: Date;
      media_id: string | null;
    }>(
      `SELECT notice_version, consent_granted, captured_at, media_id
         FROM moments_consent_records
        WHERE tenant_id = $1::uuid AND upload_session_id = $2::uuid`,
      [tenantA, sessionId],
    );
    expect(consentRows.rows).toHaveLength(1);
    expect(consentRows.rows[0]).toMatchObject({
      notice_version: "2027-01-02.v1",
      consent_granted: true,
      media_id: null,
    });
    const replay = await http()
      .post(`/api/v1/moments/public/upload/${uploadTokenA1}/sessions`)
      .set("x-forwarded-for", "203.0.113.70")
      .send({
        idempotencyKey: "wp05-consent-valid-001",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        filename: "consent.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      })
      .expect(201);
    expect(replay.body).toMatchObject({ completed: false, duplicate: true });
    const consentCount = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_consent_records WHERE tenant_id = $1::uuid AND upload_session_id = $2::uuid`,
      [tenantA, sessionId],
    );
    expect(Number(consentCount.rows[0]!.count)).toBe(1);
    const auditConsent = await admin.query(
      `SELECT 1 FROM audit_events WHERE tenant_id = $1::uuid AND action = 'moments.consent_recorded'`,
      [tenantA],
    );
    expect(auditConsent.rows).toHaveLength(1);

    const sessionRow = await admin.query<{ object_key: string }>(
      `SELECT object_key FROM moments_upload_sessions WHERE id = $1::uuid`,
      [sessionId],
    );
    await writeLocalMomentsObject({ objectKey: sessionRow.rows[0]!.object_key, bytes: jpeg });
    await http()
      .post(`/api/v1/moments/public/upload/${uploadTokenA1}/sessions/${sessionId}/complete`)
      .set("x-forwarded-for", "203.0.113.70")
      .send({ checksumSha256: sha256Hex(jpeg) })
      .expect(200);
    const uploadedMedia = await admin.query<{ id: string; public_reference: string }>(
      `SELECT id, public_reference FROM moments_media
        WHERE tenant_id = $1::uuid AND upload_session_id = $2::uuid`,
      [tenantA, sessionId],
    );
    expect(uploadedMedia.rows).toHaveLength(1);
    const linkedConsent = await admin.query<{ media_id: string | null }>(
      `SELECT media_id FROM moments_consent_records WHERE upload_session_id = $1::uuid`,
      [sessionId],
    );
    expect(linkedConsent.rows[0]!.media_id).toBe(uploadedMedia.rows[0]!.id);
    const consentList = await http()
      .get(`/api/v1/moments/events/${eventA1}/consent-records`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(
      consentList.body.some(
        (row: { noticeVersion: string; mediaReference: string | null }) =>
          row.noticeVersion === "2027-01-02.v1" && row.mediaReference === uploadedMedia.rows[0]!.public_reference,
      ),
    ).toBe(true);

    const removal = await http()
      .post("/api/v1/moments/public/removal-requests")
      .set("x-forwarded-for", "203.0.113.70")
      .send({
        eventSlug: "alpha-gala",
        mediaReference: refs.m3,
        reason: "privacy",
        details: "Please remove this photo of me from the gallery.",
        requesterName: "Guest Person",
        requesterContact: "guest@example.test",
      })
      .expect(202);
    expect(removal.body.reference).toMatch(/^REM-[A-F0-9]{10}$/);
    await http()
      .post("/api/v1/moments/public/removal-requests")
      .send({ eventSlug: "missing-event", reason: "privacy", details: "Please remove this." })
      .expect(404);
    await http()
      .post("/api/v1/moments/public/removal-requests")
      .send({ eventSlug: "alpha-gala", reason: "privacy", details: "x" })
      .expect(400);

    const requestRow = await admin.query<{
      id: string;
      public_reference: string;
      media_id: string | null;
      media_reference: string;
      status: string;
    }>(
      `SELECT id, public_reference, media_id, media_reference, status
         FROM moments_removal_requests WHERE public_reference = $1`,
      [removal.body.reference],
    );
    expect(requestRow.rows[0]).toMatchObject({
      media_id: mediaIds.m3,
      media_reference: refs.m3,
      status: "open",
    });
    const requestId = requestRow.rows[0]!.id;
    const auditRequested = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM audit_events WHERE tenant_id = $1::uuid AND action = 'moments.removal_requested'`,
      [tenantA],
    );
    expect(auditRequested.rows).toHaveLength(1);
    expect(JSON.stringify(auditRequested.rows[0]!.payload)).not.toContain("guest@example.test");

    const eventDetail = await http()
      .get(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(eventDetail.body.removalRequests.some((item: { id: string }) => item.id === requestId)).toBe(true);

    const forbiddenResolve = await http()
      .post(`/api/v1/moments/removal-requests/${requestId}/resolve`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ decision: "remove_media" });
    expect(forbiddenResolve.status).toBe(403);

    const resolved = await http()
      .post(`/api/v1/moments/removal-requests/${requestId}/resolve`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "remove_media", note: "Confirmed privacy request" })
      .expect(200);
    expect(resolved.body).toMatchObject({
      status: "resolved",
      resolutionAction: "remove_media",
      resolutionNote: "Confirmed privacy request",
    });
    const mediaAfterRemoval = await admin.query<{ moderation_status: string }>(
      `SELECT moderation_status FROM moments_media WHERE id = $1::uuid`,
      [mediaIds.m3],
    );
    expect(mediaAfterRemoval.rows[0]!.moderation_status).toBe("removed");
    await http()
      .get(`/api/v1/moments/public/galleries/alpha-gala/media/${refs.m3}/content?derivative=thumbnail`)
      .expect(404);
    const publicGalleryAfterRemoval = await http().get("/api/v1/moments/public/galleries/alpha-gala").expect(200);
    expect(
      publicGalleryAfterRemoval.body.media.some((item: { reference: string }) => item.reference === refs.m3),
    ).toBe(false);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "restricted" })
      .expect(200);
    const shareAfterRemoval = await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}`)
      .expect(200);
    expect(
      shareAfterRemoval.body.media.some((item: { reference: string }) => item.reference === refs.m3),
    ).toBe(false);
    await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.m3}/content?derivative=thumbnail`)
      .expect(404);
    await http().get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.m3}/download`).expect(404);
    const audits = await admin.query<{ action: string }>(
      `SELECT action FROM audit_events
        WHERE tenant_id = $1::uuid AND action IN ('moments.media_removed', 'moments.removal_request_resolved')`,
      [tenantA],
    );
    expect(audits.rows.map((row) => row.action).sort()).toEqual([
      "moments.media_removed",
      "moments.removal_request_resolved",
    ]);
    const secondResolve = await http()
      .post(`/api/v1/moments/removal-requests/${requestId}/resolve`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "decline" });
    expect(secondResolve.status).toBe(409);

    // Hide decision affects an approved photo immediately while retaining the row.
    const hideRequest = await http()
      .post("/api/v1/moments/public/removal-requests")
      .send({
        eventSlug: "alpha-gala",
        mediaReference: refs.m2,
        reason: "consent",
        details: "I do not consent to this photo being shown.",
      })
      .expect(202);
    const hideRow = await admin.query<{ id: string }>(
      `SELECT id FROM moments_removal_requests WHERE public_reference = $1`,
      [hideRequest.body.reference],
    );
    await http()
      .post(`/api/v1/moments/removal-requests/${hideRow.rows[0]!.id}/resolve`)
      .set(authHeaders(adminA1, tenantA))
      .send({ decision: "hide_media", note: "Temporarily hidden" })
      .expect(200);
    const hiddenMedia = await admin.query<{ moderation_status: string }>(
      `SELECT moderation_status FROM moments_media WHERE id = $1::uuid`,
      [mediaIds.m2],
    );
    expect(hiddenMedia.rows[0]!.moderation_status).toBe("hidden");
    const shareAfterHide = await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}`)
      .expect(200);
    expect(
      shareAfterHide.body.media.some((item: { reference: string }) => item.reference === refs.m2),
    ).toBe(false);
    await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.m2}/content?derivative=thumbnail`)
      .expect(404);

    // Event-level request with resolve_no_action and declined request.
    const eventLevel = await http()
      .post("/api/v1/moments/public/removal-requests")
      .send({
        eventSlug: "alpha-gala",
        reason: "other",
        details: "Please review the event privacy arrangements.",
      })
      .expect(202);
    const eventLevelRow = await admin.query<{ id: string; media_id: string | null }>(
      `SELECT id, media_id FROM moments_removal_requests WHERE public_reference = $1`,
      [eventLevel.body.reference],
    );
    expect(eventLevelRow.rows[0]!.media_id).toBeNull();
    const noMediaRemove = await http()
      .post(`/api/v1/moments/removal-requests/${eventLevelRow.rows[0]!.id}/resolve`)
      .set(authHeaders(adminA1, tenantA))
      .send({ decision: "remove_media" });
    expect(noMediaRemove.status).toBe(400);
    await http()
      .post(`/api/v1/moments/removal-requests/${eventLevelRow.rows[0]!.id}/resolve`)
      .set(authHeaders(adminA1, tenantA))
      .send({ decision: "resolve_no_action", note: "Reviewed" })
      .expect(200);
  });

  it("enforces retention holds, purges private objects and records, retries partial failure and purges credentials", async () => {
    // Retention hold overrides require authorisation and reason.
    const missingReason = await http()
      .patch(`/api/v1/moments/events/${eventA1}/retention-hold`)
      .set(authHeaders(adminA1, tenantA))
      .send({ hold: true });
    expect(missingReason.status).toBe(400);
    const setEventHold = await http()
      .patch(`/api/v1/moments/events/${eventA1}/retention-hold`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ hold: true, reason: "Operational hold test" })
      .expect(200);
    expect(setEventHold.body.retentionHold).toBe(true);
    expect(setEventHold.body.retentionHoldReason).toBe("Operational hold test");
    const clearEventHold = await http()
      .patch(`/api/v1/moments/events/${eventA1}/retention-hold`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ hold: false })
      .expect(200);
    expect(clearEventHold.body.retentionHold).toBe(false);
    const forbiddenEventHold = await http()
      .patch(`/api/v1/moments/events/${eventA1}/retention-hold`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ hold: true, reason: "Not allowed" });
    expect(forbiddenEventHold.status).toBe(403);

    const setMediaHold = await http()
      .patch(`/api/v1/moments/media/${mediaIds.m1}/retention-hold`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ hold: true, reason: "Media hold test" })
      .expect(200);
    expect(setMediaHold.body.retentionHold).toBe(true);
    const forbiddenMediaHold = await http()
      .patch(`/api/v1/moments/media/${mediaIds.m1}/retention-hold`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ hold: true, reason: "Not allowed" });
    expect(forbiddenMediaHold.status).toBe(403);
    await http()
      .patch(`/api/v1/moments/media/${mediaIds.m1}/retention-hold`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ hold: false })
      .expect(200);

    for (const [key, expected] of [
      [objectKeys.removedOld, true],
      [objectKeys.expired, true],
      [objectKeys.mediaHeld, true],
      [objectKeys.other, true],
      [objectKeys.expiredSession, true],
      [objectKeys.failedSession, true],
      [objectKeys.activeSession, true],
    ] as const) {
      expect(existsSync(localFile(key))).toBe(expected);
      if (expected) expect(statSync(localFile(key)).size).toBeGreaterThan(0);
    }

    const summary = await runMomentsRetentionOnce(
      maintenanceClient(),
      {
        batchSize: 50,
        removedGraceHours: 24,
        sessionGraceHours: 24,
        credentialRetentionDays: 30,
        intervalSeconds: 900,
      },
    );
    expect(summary.purgedMedia).toBe(2);
    expect(summary.failedMedia).toBe(0);
    expect(summary.purgedSessions).toBe(2);
    expect(summary.failedSessions).toBe(0);
    expect(summary.uploadGrantsDeleted).toBeGreaterThanOrEqual(1);
    expect(summary.shareGrantsDeleted).toBeGreaterThanOrEqual(1);
    expect(summary.rateLimitCountersDeleted).toBeGreaterThanOrEqual(1);

    // Actual private objects deleted; held and active objects retained.
    expect(existsSync(localFile(objectKeys.removedOld))).toBe(false);
    expect(existsSync(localFile(objectKeys.removedOld.replace(/\.[^.]+$/, ".thumb.jpg")))).toBe(false);
    expect(existsSync(localFile(objectKeys.expired))).toBe(false);
    expect(existsSync(localFile(objectKeys.expired.replace(/\.[^.]+$/, ".thumb.jpg")))).toBe(false);
    expect(existsSync(localFile(objectKeys.expiredSession))).toBe(false);
    expect(existsSync(localFile(objectKeys.failedSession))).toBe(false);
    expect(existsSync(localFile(objectKeys.mediaHeld))).toBe(true);
    expect(existsSync(localFile(objectKeys.other))).toBe(true);
    expect(existsSync(localFile(objectKeys.activeSession))).toBe(true);
    expect(existsSync(localFile(objectKeys.m3))).toBe(true);

    const rows = await admin.query<{
      media_count: number;
      held_media_count: number;
      other_event_media_count: number;
      expired_session_count: number;
      failed_session_count: number;
      active_session_count: number;
      expired_grant_count: number;
      expired_share_count: number;
      old_counter_count: number;
      recent_counter_count: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM moments_media WHERE id IN ($1::uuid, $2::uuid)) AS media_count,
         (SELECT count(*)::int FROM moments_media WHERE id = $3::uuid) AS held_media_count,
         (SELECT count(*)::int FROM moments_media WHERE id = $4::uuid) AS other_event_media_count,
         (SELECT count(*)::int FROM moments_upload_sessions WHERE id = $5::uuid) AS expired_session_count,
         (SELECT count(*)::int FROM moments_upload_sessions WHERE id = $6::uuid) AS failed_session_count,
         (SELECT count(*)::int FROM moments_upload_sessions WHERE id = $7::uuid) AS active_session_count,
         (SELECT count(*)::int FROM moments_upload_grants WHERE id = $8::uuid) AS expired_grant_count,
         (SELECT count(*)::int FROM moments_share_grants WHERE id = $9::uuid) AS expired_share_count,
         (SELECT count(*)::int FROM moments_rate_limit_counters WHERE bucket_key = 'wp05:old-counter') AS old_counter_count,
         (SELECT count(*)::int FROM moments_rate_limit_counters WHERE bucket_key = 'wp05:recent-counter') AS recent_counter_count`,
      [
        mediaIds.removedOld,
        mediaIds.expired,
        mediaIds.mediaHeld,
        mediaIds.other,
        sessionIds.expired,
        sessionIds.failed,
        sessionIds.active,
        grantExpiredA1,
        shareExpiredA1,
      ],
    );
    expect(rows.rows[0]).toEqual({
      media_count: 0,
      held_media_count: 1,
      other_event_media_count: 1,
      expired_session_count: 0,
      failed_session_count: 0,
      active_session_count: 1,
      expired_grant_count: 0,
      expired_share_count: 0,
      old_counter_count: 0,
      recent_counter_count: 1,
    });
    const derivativeRows = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_media_derivatives WHERE media_id IN ($1::uuid, $2::uuid)`,
      [mediaIds.removedOld, mediaIds.expired],
    );
    expect(Number(derivativeRows.rows[0]!.count)).toBe(0);
    const purgeAudits = await admin.query<{ action: string; count: string }>(
      `SELECT action, count(*)::text AS count FROM audit_events
        WHERE tenant_id = $1::uuid AND action IN (
          'moments.media_purged', 'moments.upload_session_purged',
          'moments.upload_grant_purged', 'moments.share_grant_purged'
        )
        GROUP BY action`,
      [tenantA],
    );
    const auditCount = Object.fromEntries(purgeAudits.rows.map((row) => [row.action, Number(row.count)]));
    expect(auditCount["moments.media_purged"]).toBe(2);
    expect(auditCount["moments.upload_session_purged"]).toBe(2);
    expect(auditCount["moments.upload_grant_purged"]).toBeGreaterThanOrEqual(1);
    expect(auditCount["moments.share_grant_purged"]).toBeGreaterThanOrEqual(1);

    // Purged/deleted media cannot be retrieved through any content/download route.
    await http()
      .get(`/api/v1/moments/public/galleries/alpha-gala/media/${refs.expired}/content?derivative=thumbnail`)
      .expect(404);
    await http()
      .get(`/api/v1/moments/media/${mediaIds.expired}/content?derivative=original`)
      .set(authHeaders(adminA1, tenantA))
      .expect(404);
    await http()
      .get(`/api/v1/moments/public/shares/${downloadToken}/media/${refs.expired}/content?derivative=thumbnail`)
      .expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(adminA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public" })
      .expect(200);
    const publicAfterPurge = await http().get("/api/v1/moments/public/galleries/alpha-gala").expect(200);
    expect(
      publicAfterPurge.body.media.some(
        (item: { reference: string }) => item.reference === refs.expired || item.reference === refs.removedOld,
      ),
    ).toBe(false);

    // Partial deletion failure keeps DB row/object and retries safely.
    let failedOnce = false;
    const partial = await runMomentsRetentionOnce(
      maintenanceClient(),
      {
        batchSize: 50,
        removedGraceHours: 0,
        sessionGraceHours: 24,
        credentialRetentionDays: 30,
        intervalSeconds: 900,
      },
      {
        deleteObject: async (input) => {
          if (!failedOnce && input.objectKey === objectKeys.m3) {
            failedOnce = true;
            throw new Error("simulated storage deletion failure");
          }
          await deleteMomentsObject(input);
        },
      },
    );
    expect(partial.failedMedia).toBe(1);
    expect(existsSync(localFile(objectKeys.m3))).toBe(true);
    const stillPresent = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_media WHERE id = $1::uuid`,
      [mediaIds.m3],
    );
    expect(Number(stillPresent.rows[0]!.count)).toBe(1);

    const retry = await runMomentsRetentionOnce(
      maintenanceClient(),
      {
        batchSize: 50,
        removedGraceHours: 0,
        sessionGraceHours: 24,
        credentialRetentionDays: 30,
        intervalSeconds: 900,
      },
    );
    expect(retry.purgedMedia).toBe(1);
    expect(existsSync(localFile(objectKeys.m3))).toBe(false);
    await http()
      .get(`/api/v1/moments/public/galleries/alpha-gala/media/${refs.m3}/content?derivative=thumbnail`)
      .expect(404);

    // Operations summary exposes aggregate visibility but never credentials/object keys/contact details.
    const summaryResponse = await http()
      .get(`/api/v1/moments/operations/summary?businessId=${businessA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(summaryResponse.body).toMatchObject({
      businessId: businessA1,
      storageConfigured: true,
      storageLocalDisposable: true,
      monitoringExporterConfigured: false,
    });
    expect(summaryResponse.body.downloadsAllowed24h).toBeGreaterThanOrEqual(1);
    expect(summaryResponse.body.downloadsDenied24h).toBeGreaterThanOrEqual(1);
    expect(summaryResponse.body.retentionHeldEvents).toBe(1);
    expect(summaryResponse.body.retentionHeldMedia).toBe(1);
    const rawSummary = JSON.stringify(summaryResponse.body);
    for (const forbiddenValue of [uploadTokenA1, downloadToken, objectKeys.m1, "guest@example.test", "local-private-disposable"]) {
      expect(rawSummary).not.toContain(forbiddenValue);
    }
    const unauthorizedSummary = await http()
      .get(`/api/v1/moments/operations/summary?businessId=${businessA1}`)
      .set(authHeaders(adminB1, tenantB));
    expect(unauthorizedSummary.status).toBe(403);
  });

  it("enforces direct database privileges, RLS, append-only records and archived lifecycle controls", async () => {
    const rls = await admin.query<{
      table_name: string;
      enabled: boolean;
      forced: boolean;
    }>(
      `SELECT c.relname AS table_name, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname IN (
          'moments_share_grants', 'moments_consent_records', 'moments_removal_requests',
          'moments_download_events'
        ) ORDER BY c.relname`,
    );
    expect(rls.rows).toHaveLength(4);
    for (const row of rls.rows) {
      expect(row).toMatchObject({ enabled: true, forced: true });
    }
    const privileges = await admin.query<{
      share_delete: boolean;
      consent_update: boolean;
      consent_delete: boolean;
      download_update: boolean;
      download_delete: boolean;
      removal_insert: boolean;
      removal_delete: boolean;
      app_purge: boolean;
      login_purge: boolean;
      maintenance_purge: boolean;
      maintenance_table_select: boolean;
    }>(
      `SELECT
         has_table_privilege('bomi_app', 'moments_share_grants', 'DELETE') AS share_delete,
         has_table_privilege('bomi_app', 'moments_consent_records', 'UPDATE') AS consent_update,
         has_table_privilege('bomi_app', 'moments_consent_records', 'DELETE') AS consent_delete,
         has_table_privilege('bomi_app', 'moments_download_events', 'UPDATE') AS download_update,
         has_table_privilege('bomi_app', 'moments_download_events', 'DELETE') AS download_delete,
         has_table_privilege('bomi_app', 'moments_removal_requests', 'INSERT') AS removal_insert,
         has_table_privilege('bomi_app', 'moments_removal_requests', 'DELETE') AS removal_delete,
         has_function_privilege('bomi_app', 'bomi.moments_purge_expired_credentials(integer)', 'EXECUTE') AS app_purge,
         has_function_privilege('bomi_login', 'bomi.moments_purge_expired_credentials(integer)', 'EXECUTE') AS login_purge,
         has_function_privilege('bomi_media_maintenance', 'bomi.moments_purge_expired_credentials(integer)', 'EXECUTE') AS maintenance_purge,
         has_table_privilege('bomi_media_maintenance', 'moments_media', 'SELECT') AS maintenance_table_select`,
    );
    expect(privileges.rows[0]).toEqual({
      share_delete: false,
      consent_update: false,
      consent_delete: false,
      download_update: false,
      download_delete: false,
      removal_insert: false,
      removal_delete: false,
      app_purge: false,
      login_purge: false,
      maintenance_purge: true,
      maintenance_table_select: false,
    });
    const owners = await admin.query<{ proname: string; owner: string }>(
      `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner
         FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'bomi' AND p.proname IN (
          'moments_purge_media_candidate_ids', 'moments_lock_media_for_purge',
          'moments_finalize_media_purge', 'moments_purge_session_candidate_ids',
          'moments_lock_session_for_purge', 'moments_finalize_session_purge',
          'moments_purge_expired_credentials'
        ) ORDER BY p.proname`,
    );
    expect(owners.rows).toHaveLength(7);
    expect(owners.rows.every((row) => row.owner === "bomi_media_maintenance_owner")).toBe(true);

    // Direct application-role DML is denied by grants/RLS.
    const direct = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await direct.connect();
    try {
      await direct.query("BEGIN");
      await direct.query("SET LOCAL ROLE bomi_app");
      await direct.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
      await direct.query("SELECT set_config('bomi.user_account_id', $1, true)", [adminA1]);
      const visibleA = await direct.query<{ tenant_id: string }>("SELECT tenant_id FROM moments_share_grants");
      expect(visibleA.rows.every((row) => row.tenant_id === tenantA)).toBe(true);
      await expect(direct.query("DELETE FROM moments_share_grants")).rejects.toThrow();
      await expect(direct.query("UPDATE moments_download_events SET outcome = 'allowed'")).rejects.toThrow();
      await expect(direct.query("DELETE FROM moments_media")).rejects.toThrow();
      await expect(direct.query("SELECT * FROM bomi.moments_purge_expired_credentials(30)")).rejects.toThrow();
      await direct.query("ROLLBACK");
    } finally {
      await direct.end();
    }
    const tenantBVisible = await admin.query<{ tenant_id: string }>(
      "SELECT tenant_id FROM moments_share_grants WHERE id = $1::uuid",
      [shareB1],
    );
    expect(tenantBVisible.rows[0]!.tenant_id).toBe(tenantB);
    const crossBusinessRequest = await http()
      .get(`/api/v1/moments/events/${eventA1}/removal-requests`)
      .set(authHeaders(adminB1, tenantB));
    expect(crossBusinessRequest.status).toBe(404);

    // Archived event blocks admin sharing/upload changes and public/share access.
    await http()
      .post(`/api/v1/moments/events/${eventA1}/archive`)
      .set(authHeaders(adminA1, tenantA))
      .send({ reason: "WP05 lifecycle archive" })
      .expect(200);
    const archivedPublic = await http().get("/api/v1/moments/public/galleries/alpha-gala");
    expect(archivedPublic.status).toBe(404);
    const archivedShare = await http().get(`/api/v1/moments/public/shares/${downloadToken}`);
    expect(archivedShare.status).toBe(404);
    const archivedShareCreate = await http()
      .post(`/api/v1/moments/events/${eventA1}/share-grants`)
      .set(authHeaders(adminA1, tenantA))
      .send({ purpose: "gallery_view" });
    expect(archivedShareCreate.status).toBe(409);
    const archivedUploadGrant = await http()
      .post(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(adminA1, tenantA))
      .send({});
    expect(archivedUploadGrant.status).toBe(409);
    const archivedUploadContext = await http().get(`/api/v1/moments/public/upload/${uploadTokenA1}`);
    expect(archivedUploadContext.status).toBe(404);
  });
});
