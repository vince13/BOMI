/**
 * BOMI App Hub WP03 — BOMI Moments application.
 * Disposable PostgreSQL + real NestJS HTTP + local private storage simulation + RLS.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import sharp from "sharp";
import request from "supertest";
import { createServer } from "../src/main";
import { writeLocalMomentsObject } from "../src/modules/moments/application/moments-storage";

const enabled = Boolean(
  process.env.DATABASE_URL_APP &&
    process.env.DATABASE_ADMIN_URL &&
    process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR,
);
const describeDb = enabled ? describe : describe.skip;

const tenantA = "a6030001-0000-4000-8000-000000000001";
const tenantB = "b6030001-0000-4000-8000-000000000001";
const legalA = "a6030001-0000-4000-8000-000000000010";
const legalB = "b6030001-0000-4000-8000-000000000010";
const businessA1 = "a6030001-0000-4000-8000-0000000000a1";
const businessA2 = "a6030001-0000-4000-8000-0000000000a2";
const businessB1 = "b6030001-0000-4000-8000-0000000000b1";
const installationA1 = "a6030001-0000-4000-8000-0000000000c1";
const installationA2 = "a6030001-0000-4000-8000-0000000000c2";
const installationB1 = "b6030001-0000-4000-8000-0000000000c1";
const appId = "b0a00000-0000-4000-8000-000000000001";
const appVersionId = "b0a00000-0000-4000-8000-000000000011";

const adminA1 = "a6031001-0000-4000-8000-000000000001";
const eventsA1 = "a6031001-0000-4000-8000-000000000002";
const moderatorA1 = "a6031001-0000-4000-8000-000000000003";
const galleryA1 = "a6031001-0000-4000-8000-000000000004";
const downloadA1 = "a6031001-0000-4000-8000-000000000005";
const noPermA1 = "a6031001-0000-4000-8000-000000000006";
const adminA2 = "a6031001-0000-4000-8000-000000000007";
const adminB1 = "b6031001-0000-4000-8000-000000000001";

const subjectAdminA1 = "a6032001-0000-4000-8000-000000000001";
const subjectEventsA1 = "a6032001-0000-4000-8000-000000000002";
const subjectModeratorA1 = "a6032001-0000-4000-8000-000000000003";
const subjectGalleryA1 = "a6032001-0000-4000-8000-000000000004";
const subjectDownloadA1 = "a6032001-0000-4000-8000-000000000005";
const subjectNoPermA1 = "a6032001-0000-4000-8000-000000000006";
const subjectAdminA2 = "a6032001-0000-4000-8000-000000000007";
const subjectAdminB1 = "b6032001-0000-4000-8000-000000000001";

const subjectByUser: Record<string, string> = {
  [adminA1]: subjectAdminA1,
  [eventsA1]: subjectEventsA1,
  [moderatorA1]: subjectModeratorA1,
  [galleryA1]: subjectGalleryA1,
  [downloadA1]: subjectDownloadA1,
  [noPermA1]: subjectNoPermA1,
  [adminA2]: subjectAdminA2,
  [adminB1]: subjectAdminB1,
};

const ALL_MOMENTS_PERMISSIONS = [
  "moments.events.manage",
  "moments.media.moderate",
  "moments.gallery.manage",
  "moments.media.download",
] as const;

const secret = process.env.SUPABASE_JWT_SECRET ?? "app-hub-wp03-test-secret";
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

function authHeaders(userId: string, tenantId: string, operatingBusinessId?: string) {
  return {
    authorization: `Bearer ${jwt(subjectByUser[userId]!)}`,
    "x-tenant-id": tenantId,
    ...(operatingBusinessId ? { "x-operating-business-id": operatingBusinessId } : {}),
  };
}

function sha256Hex(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

describeDb("BOMI Moments WP03 — events, guest uploads, private media, moderation and galleries", () => {
  let app: INestApplication;
  let admin: Client;
  let jpeg: Buffer;
  let png: Buffer;
  let invalidBytes: Buffer;

  let categoryCustom = "";
  let eventA1 = "";
  let eventA2 = "";
  let eventArchived = "";
  let eventSlug = "vincent-s-birthday-celebration";

  let grant1Id = "";
  let grant1Token = "";
  let grant2Id = "";
  let grant2Token = "";
  let grant2UploadUrl = "";

  let media1Id = "";
  let media2Id = "";
  let media1Reference = "";
  let media2Reference = "";

  jest.setTimeout(240_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.STOREFRONT_CREDENTIAL_KEY ??= Buffer.alloc(32, 19).toString("base64");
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
    invalidBytes = Buffer.from("this-is-not-a-valid-image-file-content-0123456789", "utf8");

    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed();
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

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
         ($1, 'Moments WP03 Tenant A', 'active'),
         ($2, 'Moments WP03 Tenant B', 'active')`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $8, 'active'), ($2, $9, 'active'), ($3, $10, 'active'),
         ($4, $11, 'active'), ($5, $12, 'active'), ($6, $13, 'active'),
         ($7, $14, 'active'), ($15, $16, 'active')`,
      [
        adminA1,
        eventsA1,
        moderatorA1,
        galleryA1,
        downloadA1,
        noPermA1,
        adminA2,
        subjectAdminA1,
        subjectEventsA1,
        subjectModeratorA1,
        subjectGalleryA1,
        subjectDownloadA1,
        subjectNoPermA1,
        subjectAdminA2,
        adminB1,
        subjectAdminB1,
      ],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'), ($1, $4, 'active'), ($1, $5, 'active'),
         ($1, $6, 'active'), ($1, $7, 'active'), ($1, $8, 'active'), ($1, $9, 'active'),
         ($2, $10, 'active')`,
      [
        tenantA,
        tenantB,
        adminA1,
        eventsA1,
        moderatorA1,
        galleryA1,
        downloadA1,
        noPermA1,
        adminA2,
        adminB1,
      ],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'Moments WP03 Tenant A Ltd', 'active', $3),
         ($4, $5, 'Moments WP03 Tenant B Ltd', 'active', $6)`,
      [legalA, tenantA, adminA1, legalB, tenantB, adminB1],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Events', 'active', $4),
         ($5, $2, $3, 'Alpha Catering', 'active', $6),
         ($7, $8, $9, 'Beta Bakery', 'active', $10)`,
      [
        businessA1,
        tenantA,
        legalA,
        adminA1,
        businessA2,
        adminA2,
        businessB1,
        tenantB,
        legalB,
        adminB1,
      ],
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
    const configs: Array<[string, string, string, string, Record<string, unknown>]> = [
      [
        tenantA,
        businessA1,
        installationA1,
        adminA1,
        {
          defaultGalleryVisibility: "restricted",
          uploadMaxBytes: 2 * 1024 * 1024,
          allowedImageTypes: ["image/jpeg", "image/png"],
          guestUploadsEnabledByDefault: true,
          retentionDays: 30,
          brandDisplayName: "Alpha Events",
        },
      ],
      [
        tenantA,
        businessA2,
        installationA2,
        adminA2,
        {
          defaultGalleryVisibility: "public",
          uploadMaxBytes: 5 * 1024 * 1024,
          allowedImageTypes: ["image/jpeg", "image/png", "image/webp"],
          guestUploadsEnabledByDefault: false,
          retentionDays: 60,
        },
      ],
      [
        tenantB,
        businessB1,
        installationB1,
        adminB1,
        {
          defaultGalleryVisibility: "private",
          uploadMaxBytes: 10 * 1024 * 1024,
          allowedImageTypes: ["image/jpeg", "image/png", "image/webp"],
          guestUploadsEnabledByDefault: true,
          retentionDays: 90,
        },
      ],
    ];
    for (const [tenantId, businessId, installationId, createdBy, config] of configs) {
      await admin.query(
        `INSERT INTO app_installation_config_versions
           (tenant_id, business_id, installation_id, version, schema_ref, schema_version,
            config, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 1, 'bomi.moments.config.v1', 1, $4::jsonb, $5::uuid)`,
        [tenantId, businessId, installationId, JSON.stringify(config), createdBy],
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
    await grant(tenantA, adminA2, businessA2, ALL_MOMENTS_PERMISSIONS);
    await grant(tenantB, adminB1, businessB1, ALL_MOMENTS_PERMISSIONS);
    await admin.query("COMMIT");
    await admin.query("SET session_replication_role = origin");
  }

  const http = () => request(app.getHttpServer());

  it("manages categories, creates/edits events with installation association and lifecycle permissions", async () => {
    const context = await http()
      .get(`/api/v1/moments/context?businessId=${businessA1}`)
      .set(authHeaders(eventsA1, tenantA))
      .expect(200);
    expect(context.body).toMatchObject({
      installationId: installationA1,
      businessId: businessA1,
      status: "active",
      installedVersion: "1.0.0",
      config: { uploadMaxBytes: 2 * 1024 * 1024, retentionDays: 30 },
    });
    await http()
      .get(`/api/v1/moments/context?businessId=${businessA1}`)
      .set(authHeaders(noPermA1, tenantA))
      .expect(403);

    const defaults = await http()
      .get(`/api/v1/moments/event-categories?installationId=${installationA1}`)
      .set(authHeaders(eventsA1, tenantA))
      .expect(200);
    expect(defaults.body.map((row: { code: string }) => row.code)).toEqual([
      "birthday",
      "wedding",
      "anniversary",
      "corporate-event",
      "graduation",
      "celebration",
      "other",
    ]);
    await http()
      .get(`/api/v1/moments/event-categories?installationId=${installationA1}`)
      .set(authHeaders(moderatorA1, tenantA))
      .expect(200);

    const createdCategory = await http()
      .post("/api/v1/moments/event-categories")
      .set(authHeaders(eventsA1, tenantA))
      .send({ installationId: installationA1, code: "gala-night", label: "Gala night", position: 15 })
      .expect(201);
    categoryCustom = createdCategory.body.id;
    expect(createdCategory.body).toMatchObject({
      code: "gala-night",
      label: "Gala night",
      position: 15,
      status: "active",
    });
    await http()
      .post("/api/v1/moments/event-categories")
      .set(authHeaders(eventsA1, tenantA))
      .send({ installationId: installationA1, code: "gala-night", label: "Duplicate" })
      .expect(409);
    await http()
      .post("/api/v1/moments/event-categories")
      .set(authHeaders(moderatorA1, tenantA))
      .send({ installationId: installationA1, code: "blocked", label: "Blocked" })
      .expect(403);
    const updatedCategory = await http()
      .patch(`/api/v1/moments/event-categories/${categoryCustom}`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ label: "Gala evening", position: 12 })
      .expect(200);
    expect(updatedCategory.body).toMatchObject({ label: "Gala evening", position: 12 });

    const createdEvent = await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(eventsA1, tenantA))
      .send({
        installationId: installationA1,
        name: "Vincent's Birthday Celebration",
        celebrantOrOrganizer: "Vincent",
        categoryCode: "birthday",
        eventDate: "2027-01-03",
        startTime: "18:00",
        endTime: "22:00",
        description: "Birthday dinner",
      })
      .expect(201);
    eventA1 = createdEvent.body.id;
    eventSlug = createdEvent.body.publicSlug;
    expect(createdEvent.body).toMatchObject({
      installationId: installationA1,
      businessId: businessA1,
      name: "Vincent's Birthday Celebration",
      celebrantOrOrganizer: "Vincent",
      categoryCode: "birthday",
      categoryLabel: "Birthday",
      eventDate: "2027-01-03",
      startTime: "18:00",
      endTime: "22:00",
      status: "active",
      uploadStatus: "open",
      galleryStatus: "draft",
      galleryVisibility: "restricted",
      publicSlug: "vincent-s-birthday-celebration",
    });
    expect(createdEvent.body.stats).toMatchObject({ totalMedia: 0, pendingMedia: 0 });

    const galaEvent = await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(eventsA1, tenantA))
      .send({
        installationId: installationA1,
        name: "Gala Night",
        celebrantOrOrganizer: "Alpha Events",
        categoryId: categoryCustom,
        eventDate: "2027-02-14",
        publicSlug: "gala-2027",
      })
      .expect(201);
    eventArchived = galaEvent.body.id;
    expect(galaEvent.body).toMatchObject({
      categoryId: categoryCustom,
      categoryCode: "gala-night",
      categoryLabel: "Gala evening",
      publicSlug: "gala-2027",
    });
    await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(eventsA1, tenantA))
      .send({
        installationId: installationA1,
        name: "Duplicate Slug Event",
        celebrantOrOrganizer: "Alpha",
        categoryCode: "other",
        eventDate: "2027-03-01",
        publicSlug: "gala-2027",
      })
      .expect(409);

    await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(eventsA1, tenantA))
      .send({
        installationId: installationA1,
        name: "Bad Date",
        celebrantOrOrganizer: "Alpha",
        categoryCode: "other",
        eventDate: "2027-02-30",
      })
      .expect(400);

    const categoriesA2 = await http()
      .get(`/api/v1/moments/event-categories?installationId=${installationA2}`)
      .set(authHeaders(adminA2, tenantA))
      .expect(200);
    const a2CategoryId = categoriesA2.body.find((row: { code: string }) => row.code === "birthday").id;
    await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(eventsA1, tenantA))
      .send({
        installationId: installationA1,
        name: "Cross installation category",
        celebrantOrOrganizer: "Alpha",
        categoryId: a2CategoryId,
        eventDate: "2027-03-02",
      })
      .expect(400);

    const createdA2 = await http()
      .post("/api/v1/moments/events")
      .set(authHeaders(adminA2, tenantA))
      .send({
        installationId: installationA2,
        name: "Catering Showcase",
        celebrantOrOrganizer: "Alpha Catering",
        categoryCode: "corporate-event",
        eventDate: "2027-04-01",
      })
      .expect(201);
    eventA2 = createdA2.body.id;
    expect(createdA2.body).toMatchObject({
      installationId: installationA2,
      businessId: businessA2,
      galleryVisibility: "public",
      uploadStatus: "closed",
    });

    const updated = await http()
      .patch(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(eventsA1, tenantA))
      .send({
        name: "Vincent's Birthday Moments",
        description: "Updated birthday description",
        publicSlug: "vincent-birthday-27",
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      id: eventA1,
      name: "Vincent's Birthday Moments",
      publicSlug: "vincent-birthday-27",
    });
    eventSlug = "vincent-birthday-27";
    await http()
      .patch(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ name: "Unauthorized edit" })
      .expect(403);

    await http()
      .post(`/api/v1/moments/events/${eventArchived}/suspend`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ reason: "Hold" })
      .expect(200);
    const reactivated = await http()
      .post(`/api/v1/moments/events/${eventArchived}/reactivate`)
      .set(authHeaders(eventsA1, tenantA))
      .send({})
      .expect(200);
    expect(reactivated.body.status).toBe("active");
    const archived = await http()
      .post(`/api/v1/moments/events/${eventArchived}/archive`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ reason: "Completed" })
      .expect(200);
    expect(archived.body).toMatchObject({ status: "archived", uploadStatus: "closed" });
    await http()
      .patch(`/api/v1/moments/events/${eventArchived}`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ name: "Cannot edit archived" })
      .expect(409);
    await http()
      .post(`/api/v1/moments/events/${eventArchived}/archive`)
      .set(authHeaders(eventsA1, tenantA))
      .send({})
      .expect(409);

    const crossBusinessUploadAccess = await http()
      .patch(`/api/v1/moments/events/${eventA2}/upload-access`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ uploadStatus: "open" });
    expect([403, 404]).toContain(crossBusinessUploadAccess.status);
    await http()
      .patch(`/api/v1/moments/events/${eventA2}/upload-access`)
      .set(authHeaders(adminA2, tenantA))
      .send({ uploadStatus: "open" })
      .expect(200);
    await http()
      .patch(`/api/v1/moments/events/${eventA2}/upload-access`)
      .set(authHeaders(adminA2, tenantA))
      .send({ uploadStatus: "closed" })
      .expect(200);
    await http()
      .patch(`/api/v1/moments/events/${eventA2}/upload-access`)
      .set(authHeaders(adminA2, tenantA))
      .send({ uploadStatus: "open" })
      .expect(200);

    const listA1 = await http()
      .get(`/api/v1/moments/events?businessId=${businessA1}`)
      .set(authHeaders(eventsA1, tenantA))
      .expect(200);
    expect(listA1.body.map((row: { id: string }) => row.id).sort()).toEqual(
      [eventA1, eventArchived].sort(),
    );
    await http()
      .get(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(adminA2, tenantA))
      .expect(404);
    await http()
      .get(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(adminB1, tenantB))
      .expect(404);
    await http()
      .get(`/api/v1/moments/events?businessId=${businessA1}`)
      .set(authHeaders(adminA2, tenantA))
      .expect(403);
  });

  it("issues hashed expiring revocable guest upload credentials and stable QR routes", async () => {
    await http()
      .post(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ label: "Unauthorized" })
      .expect(403);

    const issued = await http()
      .post(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ label: "Table 4", expiresInHours: 24 })
      .expect(201);
    grant1Id = issued.body.grant.id;
    grant1Token = issued.body.token;
    expect(grant1Token).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(issued.body.uploadUrl).toBe(
      `https://bomi.example.test/moments/upload/${grant1Token}`,
    );
    expect(issued.body.qrSvg).toContain("<svg");
    expect(issued.body.grant).toMatchObject({
      eventId: eventA1,
      label: "Table 4",
      purpose: "upload",
      status: "active",
    });

    const storedGrant = await admin.query<Record<string, unknown>>(
      `SELECT * FROM moments_upload_grants WHERE id = $1::uuid`,
      [grant1Id],
    );
    expect(storedGrant.rows[0]?.token_hash).toBe(sha256Hex(grant1Token));
    expect(JSON.stringify(storedGrant.rows[0])).not.toContain(grant1Token);

    const audit = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'moments.upload_grant_issued'
          AND object_id = $2::uuid`,
      [tenantA, grant1Id],
    );
    expect(audit.rows).toHaveLength(1);
    expect(JSON.stringify(audit.rows[0]?.payload)).not.toContain(grant1Token);

    // QR/upload URL is token-addressed and survives event rename/slug change.
    const renamed = await http()
      .patch(`/api/v1/moments/events/${eventA1}`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ publicSlug: "vincent-renamed-2027", name: "Vincent's Renamed Celebration" })
      .expect(200);
    eventSlug = renamed.body.publicSlug;
    expect(eventSlug).toBe("vincent-renamed-2027");
    const context = await http()
      .get(`/api/v1/moments/public/upload/${grant1Token}`)
      .expect(200);
    expect(context.body).toMatchObject({
      eventName: "Vincent's Renamed Celebration",
      celebrantOrOrganizer: "Vincent",
      categoryLabel: "Birthday",
      uploadMaxBytes: 2 * 1024 * 1024,
      allowedImageTypes: ["image/jpeg", "image/png"],
      retentionDays: 30,
    });
    const rawContext = JSON.stringify(context.body);
    expect(rawContext).not.toContain(installationA1);
    expect(rawContext).not.toContain(businessA1);
    expect(rawContext).not.toContain(tenantA);
    expect(rawContext).not.toContain("installationId");

    const second = await http()
      .post(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ label: "Table 5", expiresInHours: 48 })
      .expect(201);
    grant2Id = second.body.grant.id;
    grant2Token = second.body.token;
    grant2UploadUrl = second.body.uploadUrl;
    const listed = await http()
      .get(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(moderatorA1, tenantA))
      .expect(200);
    expect(listed.body.map((row: { id: string }) => row.id)).toEqual(
      expect.arrayContaining([grant1Id, grant2Id]),
    );
    expect(JSON.stringify(listed.body)).not.toContain(grant1Token);

    await http()
      .post(`/api/v1/moments/upload-grants/${grant2Id}/revoke`)
      .set(authHeaders(eventsA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .get(`/api/v1/moments/public/upload/${grant2Token}`)
      .expect(404);
    await http()
      .post(`/api/v1/moments/upload-grants/${grant2Id}/revoke`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({})
      .expect(403);

    const expiredToken = randomBytes(32).toString("base64url");
    await admin.query(
      `INSERT INTO moments_upload_grants
         (tenant_id, business_id, installation_id, event_id, label, token_hash,
          purpose, status, expires_at, created_by)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'Expired', $5, 'upload',
               'active', now() - interval '1 minute', $6::uuid)`,
      [tenantA, businessA1, installationA1, eventA1, sha256Hex(expiredToken), eventsA1],
    );
    await http().get(`/api/v1/moments/public/upload/${expiredToken}`).expect(404);

    // Upload closure and event suspension revoke effective guest access without deleting grants.
    const pausedGrant = await http()
      .post(`/api/v1/moments/events/${eventA1}/upload-grants`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ label: "Temporary" })
      .expect(201);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/upload-access`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ uploadStatus: "closed", reason: "Uploads closed" })
      .expect(200);
    await http()
      .get(`/api/v1/moments/public/upload/${pausedGrant.body.token}`)
      .expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/upload-access`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ uploadStatus: "open" })
      .expect(200);
    await http()
      .get(`/api/v1/moments/public/upload/${pausedGrant.body.token}`)
      .expect(200);
    await http()
      .post(`/api/v1/moments/events/${eventA1}/suspend`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ reason: "Paused" })
      .expect(200);
    await http()
      .get(`/api/v1/moments/public/upload/${pausedGrant.body.token}`)
      .expect(404);
    await http()
      .post(`/api/v1/moments/events/${eventA1}/reactivate`)
      .set(authHeaders(eventsA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .get(`/api/v1/moments/public/upload/${pausedGrant.body.token}`)
      .expect(200);
  });

  it("handles guest image intents, limits, private storage verification, retries and failures", async () => {
    const publicContext = await http()
      .get(`/api/v1/moments/public/upload/${grant1Token}`)
      .expect(200);
    expect(publicContext.body.uploadMaxBytes).toBe(2 * 1024 * 1024);

    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "bad-type-key-000001",
        contentType: "image/gif",
        byteSize: 100,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "bad.gif",
      })
      .expect(400);
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "too-large-key-000001",
        contentType: "image/jpeg",
        byteSize: 2 * 1024 * 1024 + 1,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "too-big.jpg",
      })
      .expect(400)
      .expect((response) => expect(response.body.code).toBe("upload_too_large"));
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "webp-disallowed-0001",
        contentType: "image/webp",
        byteSize: 100,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "photo.webp",
      })
      .expect(400)
      .expect((response) => expect(response.body.code).toBe("upload_invalid_type"));
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "short",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "photo.jpg",
      })
      .expect(400);

    const intentKey1 = "birthday-jpeg-00000001";
    const intent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: intentKey1,
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "birthday.jpg",
      })
      .expect(201);
    const session1 = intent.body.uploadSessionId;
    expect(intent.body).toMatchObject({
      completed: false,
      duplicate: false,
      upload: { method: "PUT", headers: { "content-type": "image/jpeg" } },
    });
    expect(intent.body.upload.url).toMatch(/^local-disposable:\/\//);
    const session1Row = await admin.query<{
      object_key: string;
      bucket: string;
      status: string;
      expected_byte_size: string;
    }>(
      `SELECT object_key, bucket, status, expected_byte_size
         FROM moments_upload_sessions WHERE id = $1::uuid`,
      [session1],
    );
    const session1ObjectKey = session1Row.rows[0]!.object_key;
    expect(session1ObjectKey.startsWith(`${tenantA}/moments/${installationA1}/${eventA1}/`)).toBe(true);
    expect(session1Row.rows[0]!.bucket).toBe("local-private-disposable");

    const replayIntent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: intentKey1,
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "birthday.jpg",
      })
      .expect(201);
    expect(replayIntent.body).toMatchObject({
      uploadSessionId: session1,
      duplicate: true,
      completed: false,
    });
    const sessionCount = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_upload_sessions
        WHERE upload_grant_id = $1::uuid AND idempotency_key = $2`,
      [grant1Id, intentKey1],
    );
    expect(Number(sessionCount.rows[0]!.count)).toBe(1);

    const pending1 = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "pending-one-00000001",
        contentType: "image/jpeg",
        byteSize: 100,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "pending-1.jpg",
      })
      .expect(201);
    expect(pending1.body.completed).toBe(false);
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "pending-two-00000002",
        contentType: "image/jpeg",
        byteSize: 100,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "pending-2.jpg",
      })
      .expect(201);
    const pendingLimit = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "pending-three-000003",
        contentType: "image/jpeg",
        byteSize: 100,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "pending-3.jpg",
      })
      .expect(429);
    expect(pendingLimit.body.code).toBe("upload_pending_limit");

    // Interrupted upload: completion fails until the verified object arrives, then retry succeeds.
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${session1}/complete`)
      .send({})
      .expect(409)
      .expect((response) => expect(response.body.code).toBe("upload_not_received"));
    await writeLocalMomentsObject({ objectKey: session1ObjectKey, bytes: jpeg });
    const completed = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${session1}/complete`)
      .send({ checksumSha256: sha256Hex(jpeg) })
      .expect(200);
    expect(completed.body).toEqual({
      success: true,
      duplicate: false,
      status: "pending_moderation",
    });

    const mediaRows = await admin.query<{
      id: string;
      public_reference: string;
      moderation_status: string;
      processing_status: string;
      bucket: string;
      object_key: string;
      content_type: string;
      byte_size: string;
      checksum_sha256: string;
      width: number;
      height: number;
      retention_until: string;
      upload_session_id: string;
    }>(
      `SELECT id, public_reference, moderation_status, processing_status, bucket, object_key,
              content_type, byte_size, checksum_sha256, width, height, retention_until,
              upload_session_id
         FROM moments_media WHERE upload_session_id = $1::uuid`,
      [session1],
    );
    expect(mediaRows.rows).toHaveLength(1);
    const media1 = mediaRows.rows[0]!;
    media1Id = media1.id;
    media1Reference = media1.public_reference;
    expect(media1).toMatchObject({
      moderation_status: "pending",
      processing_status: "ready",
      bucket: "local-private-disposable",
      content_type: "image/jpeg",
      checksum_sha256: sha256Hex(jpeg),
      width: 80,
      height: 60,
    });
    expect(media1.public_reference).toMatch(/^MOM-[A-F0-9]{10}$/);
    expect(media1.bucket).not.toBe("public");
    expect(media1.object_key).toBe(session1ObjectKey);
    const retentionDays = (new Date(media1.retention_until).getTime() - Date.now()) / 86_400_000;
    expect(retentionDays).toBeGreaterThan(29);
    expect(retentionDays).toBeLessThan(31);

    const derivative = await admin.query<{
      bucket: string;
      object_key: string;
      content_type: string;
      byte_size: string;
    }>(
      `SELECT bucket, object_key, content_type, byte_size
         FROM moments_media_derivatives WHERE media_id = $1::uuid AND kind = 'thumbnail'`,
      [media1Id],
    );
    expect(derivative.rows).toHaveLength(1);
    expect(derivative.rows[0]).toMatchObject({
      bucket: "local-private-disposable",
      content_type: "image/jpeg",
    });
    const derivativePath = path.join(
      process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR!,
      derivative.rows[0]!.object_key,
    );
    expect(existsSync(derivativePath)).toBe(true);
    expect(statSync(derivativePath).size).toBeGreaterThan(0);

    const uploadAudit = await admin.query<{ actor_user_account_id: string | null; payload: Record<string, unknown> }>(
      `SELECT actor_user_account_id, payload FROM audit_events
        WHERE tenant_id = $1::uuid AND action = 'moments.media_uploaded' AND object_id = $2::uuid`,
      [tenantA, media1Id],
    );
    expect(uploadAudit.rows).toHaveLength(1);
    expect(uploadAudit.rows[0]!.actor_user_account_id).toBeNull();
    expect(uploadAudit.rows[0]!.payload).toMatchObject({
      eventId: eventA1,
      publicReference: media1Reference,
      moderationStatus: "pending",
    });

    const retryComplete = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${session1}/complete`)
      .send({ checksumSha256: sha256Hex(jpeg) })
      .expect(200);
    expect(retryComplete.body).toEqual({
      success: true,
      duplicate: true,
      status: "pending_moderation",
    });
    const duplicateIntent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: intentKey1,
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "birthday.jpg",
      })
      .expect(201);
    expect(duplicateIntent.body).toMatchObject({
      uploadSessionId: session1,
      completed: true,
      duplicate: true,
    });

    // Existing-photo path (PNG) with interrupted upload then successful retry.
    const pngIntent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "table-png-00000000005",
        contentType: "image/png",
        byteSize: png.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "table.png",
      })
      .expect(201);
    const sessionPng = pngIntent.body.uploadSessionId;
    const sessionPngRow = await admin.query<{ object_key: string }>(
      `SELECT object_key FROM moments_upload_sessions WHERE id = $1::uuid`,
      [sessionPng],
    );
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${sessionPng}/complete`)
      .send({ checksumSha256: sha256Hex(png) })
      .expect(409);
    await writeLocalMomentsObject({ objectKey: sessionPngRow.rows[0]!.object_key, bytes: png });
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${sessionPng}/complete`)
      .send({ checksumSha256: sha256Hex(png) })
      .expect(200);
    const media2 = await admin.query<{
      id: string;
      public_reference: string;
      content_type: string;
      width: number;
      height: number;
    }>(
      `SELECT id, public_reference, content_type, width, height
         FROM moments_media WHERE upload_session_id = $1::uuid`,
      [sessionPng],
    );
    media2Id = media2.rows[0]!.id;
    media2Reference = media2.rows[0]!.public_reference;
    expect(media2.rows[0]).toMatchObject({ content_type: "image/png", width: 40, height: 30 });

    // Invalid file content is rejected and the session is marked failed.
    const badIntent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "invalid-content-00006",
        contentType: "image/jpeg",
        byteSize: invalidBytes.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "fake.jpg",
      })
      .expect(201);
    const badSession = badIntent.body.uploadSessionId;
    const badRow = await admin.query<{ object_key: string }>(
      `SELECT object_key FROM moments_upload_sessions WHERE id = $1::uuid`,
      [badSession],
    );
    await writeLocalMomentsObject({ objectKey: badRow.rows[0]!.object_key, bytes: invalidBytes });
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${badSession}/complete`)
      .send({ checksumSha256: sha256Hex(invalidBytes) })
      .expect(400)
      .expect((response) => expect(response.body.code).toBe("upload_invalid_type"));
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${badSession}/complete`)
      .send({ checksumSha256: sha256Hex(invalidBytes) })
      .expect(409);

    // Checksum mismatch rejects and fails the session.
    const checksumIntent = await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions`)
      .send({
        idempotencyKey: "checksum-bad-00000007",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "checksum.jpg",
      })
      .expect(201);
    const checksumSession = checksumIntent.body.uploadSessionId;
    const checksumRow = await admin.query<{ object_key: string }>(
      `SELECT object_key FROM moments_upload_sessions WHERE id = $1::uuid`,
      [checksumSession],
    );
    await writeLocalMomentsObject({ objectKey: checksumRow.rows[0]!.object_key, bytes: jpeg });
    await http()
      .post(`/api/v1/moments/public/upload/${grant1Token}/sessions/${checksumSession}/complete`)
      .send({ checksumSha256: "0".repeat(64) })
      .expect(400)
      .expect((response) => expect(response.body.code).toBe("upload_checksum_mismatch"));

    const mediaCount = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM moments_media WHERE event_id = $1::uuid`,
      [eventA1],
    );
    expect(Number(mediaCount.rows[0]!.count)).toBe(2);
  });

  it("enforces moderation, safe public config, gallery visibility, downloads and audit records", async () => {
    const list = await http()
      .get(`/api/v1/moments/events/${eventA1}/media`)
      .set(authHeaders(moderatorA1, tenantA))
      .expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.map((row: { id: string }) => row.id).sort()).toEqual([media1Id, media2Id].sort());
    const rawList = JSON.stringify(list.body);
    expect(rawList).not.toContain("object_key");
    expect(rawList).not.toContain("local-private-disposable");
    expect(rawList).not.toContain(tenantA);

    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public" })
      .expect(403);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public" })
      .expect(403);
    const publishedGallery = await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryStatus: "published", galleryVisibility: "public", reason: "Ready" })
      .expect(200);
    expect(publishedGallery.body).toMatchObject({
      galleryStatus: "published",
      galleryVisibility: "public",
    });

    const emptyPublic = await http()
      .get(`/api/v1/moments/public/galleries/${eventSlug}`)
      .expect(200);
    expect(emptyPublic.body.media).toEqual([]);
    expect(emptyPublic.body.event).toMatchObject({
      name: "Vincent's Renamed Celebration",
      celebrantOrOrganizer: "Vincent",
      categoryLabel: "Birthday",
    });

    const approved1 = await http()
      .post(`/api/v1/moments/media/${media1Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "approve", reason: "Looks good" })
      .expect(200);
    expect(approved1.body).toMatchObject({
      id: media1Id,
      moderationStatus: "approved",
      moderationReason: "Looks good",
    });
    await http()
      .post(`/api/v1/moments/media/${media1Id}/moderate`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ decision: "reject" })
      .expect(403);

    const publicGallery = await http()
      .get(`/api/v1/moments/public/galleries/${eventSlug}`)
      .expect(200);
    expect(publicGallery.body.media).toHaveLength(1);
    expect(publicGallery.body.media[0]).toMatchObject({
      reference: media1Reference,
      contentType: "image/jpeg",
      width: 80,
      height: 60,
    });
    const rawGallery = JSON.stringify(publicGallery.body);
    expect(rawGallery).not.toContain(media1Id);
    expect(rawGallery).not.toContain(media2Id);
    expect(rawGallery).not.toContain("local-private-disposable");
    expect(rawGallery).not.toContain(tenantA);
    expect(rawGallery).not.toContain(`${tenantA}/moments/`);

    const publicThumb = await http()
      .get(
        `/api/v1/moments/public/galleries/${eventSlug}/media/${media1Reference}/content?derivative=thumbnail`,
      )
      .expect(200);
    expect(publicThumb.headers["content-type"]).toContain("image/jpeg");
    expect(publicThumb.body.length).toBeGreaterThan(0);
    const publicOriginal = await http()
      .get(
        `/api/v1/moments/public/galleries/${eventSlug}/media/${media1Reference}/content?derivative=original`,
      )
      .expect(200);
    expect(publicOriginal.headers["content-type"]).toContain("image/jpeg");
    expect(publicOriginal.body.length).toBe(jpeg.length);
    await http()
      .get(
        `/api/v1/moments/public/galleries/${eventSlug}/media/${media2Reference}/content?derivative=thumbnail`,
      )
      .expect(404);

    const operatorThumb = await http()
      .get(`/api/v1/moments/media/${media1Id}/content?derivative=thumbnail`)
      .set(authHeaders(moderatorA1, tenantA))
      .expect(200);
    expect(operatorThumb.headers["content-type"]).toContain("image/jpeg");
    const operatorOriginal = await http()
      .get(`/api/v1/moments/media/${media1Id}/content?derivative=original`)
      .set(authHeaders(downloadA1, tenantA))
      .expect(200);
    expect(operatorOriginal.body.length).toBe(jpeg.length);
    await http()
      .get(`/api/v1/moments/media/${media1Id}/content?derivative=original`)
      .set(authHeaders(noPermA1, tenantA))
      .expect(404);
    await http().get(`/api/v1/moments/media/${media1Id}/content`).expect(401);

    const rejected = await http()
      .post(`/api/v1/moments/media/${media2Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "reject", reason: "Unclear photo" })
      .expect(200);
    expect(rejected.body.moderationStatus).toBe("rejected");
    expect(
      (await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200)).body.media,
    ).toHaveLength(1);

    const hidden = await http()
      .post(`/api/v1/moments/media/${media1Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "hide", reason: "Privacy request" })
      .expect(200);
    expect(hidden.body.moderationStatus).toBe("hidden");
    expect(
      (await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200)).body.media,
    ).toEqual([]);
    await http()
      .post(`/api/v1/moments/media/${media1Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "approve" })
      .expect(200);
    expect(
      (await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200)).body.media,
    ).toHaveLength(1);

    const removed = await http()
      .post(`/api/v1/moments/media/${media2Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "remove", reason: "Withdrawn" })
      .expect(200);
    expect(removed.body.moderationStatus).toBe("removed");
    await http()
      .post(`/api/v1/moments/media/${media2Id}/moderate`)
      .set(authHeaders(moderatorA1, tenantA))
      .send({ decision: "approve" })
      .expect(409);

    // Closing uploads does not remove a published gallery.
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/upload-access`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ uploadStatus: "closed" })
      .expect(200);
    expect(
      (await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200)).body.media,
    ).toHaveLength(1);
    await http().get(`/api/v1/moments/public/upload/${grant1Token}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/upload-access`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ uploadStatus: "open" })
      .expect(200);
    await http().get(`/api/v1/moments/public/upload/${grant1Token}`).expect(200);

    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryVisibility: "restricted" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryVisibility: "public" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryStatus: "unpublished" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryStatus: "published" })
      .expect(200);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryStatus: "suspended" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(404);
    await http()
      .patch(`/api/v1/moments/events/${eventA1}/gallery`)
      .set(authHeaders(galleryA1, tenantA))
      .send({ galleryStatus: "published" })
      .expect(200);
    await http().get(`/api/v1/moments/public/galleries/${eventSlug}`).expect(200);

    const audit = await admin.query<{ action: string }>(
      `SELECT action FROM audit_events
        WHERE tenant_id = $1::uuid
          AND object_type IN ('moments_event', 'moments_media', 'moments_event_category',
                              'moments_upload_grant')
        ORDER BY occurred_at, id`,
      [tenantA],
    );
    const actions = new Set(audit.rows.map((row) => row.action));
    expect([...actions].sort()).toEqual(
      expect.arrayContaining([
        "moments.category_created",
        "moments.category_updated",
        "moments.event_created",
        "moments.event_updated",
        "moments.event_suspended",
        "moments.event_reactivated",
        "moments.event_archived",
        "moments.event_upload_access_changed",
        "moments.upload_grant_issued",
        "moments.upload_grant_revoked",
        "moments.media_uploaded",
        "moments.media_approved",
        "moments.media_rejected",
        "moments.media_hidden",
        "moments.media_removed",
        "moments.gallery_published",
        "moments.gallery_suspended",
        "moments.gallery_unpublished",
        "moments.gallery_visibility_changed",
      ]),
    );
  });

  it("isolates events, tokens, tenants and enforces RLS, privileges and rate limits", async () => {
    // Cross-event token cannot complete another event's session.
    const event2Grant = await http()
      .post(`/api/v1/moments/events/${eventArchived}/upload-grants`)
      .set(authHeaders(eventsA1, tenantA))
      .send({ label: "Archived event" })
      .expect(409);
    void event2Grant;
    const eventAGrant = await http()
      .post(`/api/v1/moments/events/${eventA2}/upload-grants`)
      .set(authHeaders(adminA2, tenantA))
      .send({ label: "A2 Table" })
      .expect(201);
    const eventASession = await http()
      .post(`/api/v1/moments/public/upload/${eventAGrant.body.token}/sessions`)
      .send({
        idempotencyKey: "a2-session-0000000001",
        contentType: "image/jpeg",
        byteSize: jpeg.length,
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
        filename: "a2.jpg",
      })
      .expect(201);
    await http()
      .post(
        `/api/v1/moments/public/upload/${grant1Token}/sessions/${eventASession.body.uploadSessionId}/complete`,
      )
      .send({})
      .expect(404)
      .expect((response) => expect(response.body.code).toBe("upload_session_unavailable"));

    const rls = await admin.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])
        ORDER BY c.relname`,
      [[
        "moments_permission_grants",
        "moments_event_categories",
        "moments_events",
        "moments_upload_grants",
        "moments_upload_sessions",
        "moments_media",
        "moments_media_derivatives",
        "moments_rate_limit_counters",
      ]],
    );
    expect(rls.rows).toHaveLength(8);
    expect(rls.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);

    const rlsSession = async <T>(
      tenantId: string | null,
      userId: string | null,
      work: (client: Client) => Promise<T>,
    ): Promise<T> => {
      await admin.query("BEGIN");
      await admin.query("SET LOCAL ROLE bomi_app");
      if (tenantId) await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
      if (userId) await admin.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
      try {
        const result = await work(admin);
        await admin.query("COMMIT");
        return result;
      } catch (error) {
        await admin.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
    };

    const visibleEventsA1 = await rlsSession(tenantA, adminA1, (client) =>
      client.query<{ id: string }>("SELECT id FROM moments_events ORDER BY id"),
    );
    expect(visibleEventsA1.rows.map((row) => row.id).sort()).toEqual(
      [eventA1, eventArchived].sort(),
    );
    const visibleEventsA2 = await rlsSession(tenantA, adminA2, (client) =>
      client.query<{ id: string }>("SELECT id FROM moments_events ORDER BY id"),
    );
    expect(visibleEventsA2.rows.map((row) => row.id)).toEqual([eventA2]);
    const visibleEventsB = await rlsSession(tenantB, adminB1, (client) =>
      client.query<{ id: string }>("SELECT id FROM moments_events ORDER BY id"),
    );
    expect(visibleEventsB.rows).toEqual([]);
    const noTenantEvents = await rlsSession(null, null, (client) =>
      client.query<{ id: string }>("SELECT id FROM moments_events"),
    );
    expect(noTenantEvents.rows).toEqual([]);
    const noTenantMedia = await rlsSession(null, null, (client) =>
      client.query<{ id: string }>("SELECT id FROM moments_media"),
    );
    expect(noTenantMedia.rows).toEqual([]);

    const eventsOnlyModerate = await rlsSession(tenantA, eventsA1, (client) =>
      client.query(
        "UPDATE moments_media SET moderation_status = 'approved' WHERE id = $1::uuid",
        [media1Id],
      ),
    );
    expect(eventsOnlyModerate.rowCount).toBe(0);
    await expect(
      rlsSession(tenantA, moderatorA1, (client) =>
        client.query("DELETE FROM moments_media WHERE id = $1::uuid", [media1Id]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      rlsSession(tenantA, moderatorA1, (client) =>
        client.query(
          `INSERT INTO moments_media_derivatives
             (tenant_id, business_id, media_id, kind, bucket, object_key, content_type, byte_size)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'thumbnail', 'b', 'k', 'image/jpeg', 1)`,
          [tenantA, businessA1, media1Id],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const mediaSessionRow = await admin.query<{ upload_session_id: string }>(
      "SELECT upload_session_id FROM moments_media WHERE id = $1::uuid",
      [media1Id],
    );
    const mediaSessionId = mediaSessionRow.rows[0]!.upload_session_id;
    await expect(
      rlsSession(tenantA, moderatorA1, (client) =>
        client.query(
          "UPDATE moments_upload_sessions SET status = 'completed' WHERE id = $1::uuid",
          [mediaSessionId],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    const nonMomentsPermission = await admin.query<{ id: string }>(
      "SELECT id FROM permissions WHERE code = 'apps.install'",
    );
    await expect(
      admin.query(
        `INSERT INTO moments_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'business', $4::uuid, 'active', $2::uuid)`,
        [tenantA, eventsA1, nonMomentsPermission.rows[0]!.id, businessA1],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    const rateResults = await rlsSession(tenantA, eventsA1, async (client) => {
      const first = await client.query<{ allowed: boolean }>(
        "SELECT bomi.moments_rate_limit_hit('wp03:test:rate', 2, 60) AS allowed",
      );
      const second = await client.query<{ allowed: boolean }>(
        "SELECT bomi.moments_rate_limit_hit('wp03:test:rate', 2, 60) AS allowed",
      );
      const third = await client.query<{ allowed: boolean }>(
        "SELECT bomi.moments_rate_limit_hit('wp03:test:rate', 2, 60) AS allowed",
      );
      return [first.rows[0]?.allowed, second.rows[0]?.allowed, third.rows[0]?.allowed];
    });
    expect(rateResults).toEqual([true, true, false]);

    // Archived event has no public gallery or upload access.
    await http().get(`/api/v1/moments/public/galleries/gala-2027`).expect(404);
    await http().get(`/api/v1/moments/public/galleries/unknown-slug`).expect(404);
  });

});
