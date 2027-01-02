/**
 * BOMI App Hub WP02 — Deployment and placement framework.
 * Disposable PostgreSQL + real NestJS HTTP + signed storefront ingress + direct RLS.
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

const tenantA = "a5990001-0000-4000-8000-000000000001";
const tenantB = "b5990001-0000-4000-8000-000000000001";
const legalA = "a5990001-0000-4000-8000-000000000010";
const legalB = "b5990001-0000-4000-8000-000000000010";
const businessA1 = "a5990001-0000-4000-8000-0000000000a1";
const businessA2 = "a5990001-0000-4000-8000-0000000000a2";
const businessB1 = "b5990001-0000-4000-8000-0000000000b1";

const storefrontA1 = "a5990001-0000-4000-8000-0000000001c1";
const storefrontA1b = "a5990001-0000-4000-8000-0000000001c2";
const storefrontA1Unregistered = "a5990001-0000-4000-8000-0000000001c3";
const storefrontA2 = "a5990001-0000-4000-8000-0000000002c1";
const storefrontB1 = "b5990001-0000-4000-8000-0000000000b1";

const adminA1 = "a5991001-0000-4000-8000-000000000001";
const placementsA1 = "a5991001-0000-4000-8000-000000000002";
const publisherA1 = "a5991001-0000-4000-8000-000000000003";
const installerA1 = "a5991001-0000-4000-8000-000000000004";
const viewerA1 = "a5991001-0000-4000-8000-000000000005";
const adminA2 = "a5991001-0000-4000-8000-000000000006";
const adminB1 = "b5991001-0000-4000-8000-000000000001";

const subjectAdminA1 = "a5992001-0000-4000-8000-000000000001";
const subjectPlacementsA1 = "a5992001-0000-4000-8000-000000000002";
const subjectPublisherA1 = "a5992001-0000-4000-8000-000000000003";
const subjectInstallerA1 = "a5992001-0000-4000-8000-000000000004";
const subjectViewerA1 = "a5992001-0000-4000-8000-000000000005";
const subjectAdminA2 = "a5992001-0000-4000-8000-000000000006";
const subjectAdminB1 = "b5992001-0000-4000-8000-000000000001";

const subjectByUser: Record<string, string> = {
  [adminA1]: subjectAdminA1,
  [placementsA1]: subjectPlacementsA1,
  [publisherA1]: subjectPublisherA1,
  [installerA1]: subjectInstallerA1,
  [viewerA1]: subjectViewerA1,
  [adminA2]: subjectAdminA2,
  [adminB1]: subjectAdminB1,
};

const ALL_APPS_PERMISSIONS = [
  "apps.catalogue.read",
  "apps.install",
  "apps.manage",
  "apps.configure",
  "apps.placements.manage",
  "apps.publish",
  "apps.uninstall",
] as const;

const secret = process.env.SUPABASE_JWT_SECRET ?? "app-hub-wp02-test-secret";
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

describeDb("BOMI App Hub WP02 — channels, placements and deployment API", () => {
  let app: INestApplication;
  let admin: Client;
  let permissionIds = new Map<string, string>();
  const credentials = new Map<string, { id: string; keyPrefix: string; secret: string }>();
  let signedCounter = 0;

  let channelA1 = "";
  let channelA1b = "";
  let channelA2 = "";
  let channelB1 = "";
  let installationA1 = "";
  let installationA2 = "";
  let installationB1 = "";
  let placementA1Draft = "";
  let placementA1Nav = "";
  let placementA1bNav = "";
  let placementA2 = "";

  jest.setTimeout(240_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.STOREFRONT_CREDENTIAL_KEY ??= Buffer.alloc(32, 17).toString("base64");
    process.env.STOREFRONT_CREDENTIAL_KEY_VERSION ??= "1";
    delete process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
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
      [[...ALL_APPS_PERMISSIONS]],
    );
    permissionIds = new Map(permissions.rows.map((row) => [row.code, row.id]));

    for (const [label, id] of [
      ["sfA1", "a5993001-0000-4000-8000-000000000001"],
      ["sfA1b", "a5993001-0000-4000-8000-000000000002"],
      ["sfA1unregistered", "a5993001-0000-4000-8000-000000000003"],
      ["sfA2", "a5993001-0000-4000-8000-000000000004"],
      ["sfB1", "b5993001-0000-4000-8000-000000000001"],
    ] as const) {
      const keyPrefix = generateCredentialKeyPrefix();
      const signingSecret = randomBytes(32).toString("base64url");
      credentials.set(label, { id, keyPrefix, secret: signingSecret });
    }

    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
         ($1, 'App Hub WP02 Tenant A', 'active'),
         ($2, 'App Hub WP02 Tenant B', 'active')`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $8, 'active'), ($2, $9, 'active'), ($3, $10, 'active'),
         ($4, $11, 'active'), ($5, $12, 'active'), ($6, $13, 'active'), ($7, $14, 'active')`,
      [
        adminA1,
        placementsA1,
        publisherA1,
        installerA1,
        viewerA1,
        adminA2,
        adminB1,
        subjectAdminA1,
        subjectPlacementsA1,
        subjectPublisherA1,
        subjectInstallerA1,
        subjectViewerA1,
        subjectAdminA2,
        subjectAdminB1,
      ],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
         ($1, $3, 'active'), ($1, $4, 'active'), ($1, $5, 'active'),
         ($1, $6, 'active'), ($1, $7, 'active'), ($1, $8, 'active'),
         ($2, $9, 'active')`,
      [
        tenantA,
        tenantB,
        adminA1,
        placementsA1,
        publisherA1,
        installerA1,
        viewerA1,
        adminA2,
        adminB1,
      ],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'App Hub WP02 Tenant A Ltd', 'active', $3),
         ($4, $5, 'App Hub WP02 Tenant B Ltd', 'active', $6)`,
      [legalA, tenantA, adminA1, legalB, tenantB, adminB1],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Events', 'active', $4),
         ($5, $2, $3, 'Alpha Catering', 'active', $4),
         ($6, $7, $8, 'Beta Bakery', 'active', $9)`,
      [businessA1, tenantA, legalA, adminA1, businessA2, businessB1, tenantB, legalB, adminB1],
    );

    const storefrontRows: Array<[string, string, string, string, string, string]> = [
      [storefrontA1, tenantA, businessA1, "Alpha Events Website", "alpha-events", adminA1],
      [storefrontA1b, tenantA, businessA1, "Alpha Catering Website", "alpha-catering", adminA1],
      [
        storefrontA1Unregistered,
        tenantA,
        businessA1,
        "Alpha Unregistered Website",
        "alpha-unregistered",
        adminA1,
      ],
      [storefrontA2, tenantA, businessA2, "Alpha Catering Events Site", "alpha-catering-events", adminA2],
      [storefrontB1, tenantB, businessB1, "Beta Website", "beta-website", adminB1],
    ];
    for (const [id, tenant, business, name, slug, createdBy] of storefrontRows) {
      await admin.query(
        `INSERT INTO commerce_storefronts
           (id, tenant_id, business_id, name, slug, status, publication_state,
            default_currency, time_zone, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, 'active', 'published',
                 'NGN', 'Africa/Lagos', $6::uuid)`,
        [id, tenant, business, name, slug, createdBy],
      );
    }
    await admin.query(
      `INSERT INTO commerce_storefront_domains (tenant_id, storefront_id, hostname, is_primary) VALUES
         ($1::uuid, $2::uuid, 'alpha-events.example.test', true),
         ($1::uuid, $3::uuid, 'alpha-catering.example.test', true),
         ($1::uuid, $4::uuid, 'alpha-catering-events.example.test', true),
         ($5::uuid, $6::uuid, 'beta.example.test', true)`,
      [tenantA, storefrontA1, storefrontA1b, storefrontA2, tenantB, storefrontB1],
    );
    for (const [label, tenant, storefront, createdBy] of [
      ["sfA1", tenantA, storefrontA1, adminA1],
      ["sfA1b", tenantA, storefrontA1b, adminA1],
      ["sfA1unregistered", tenantA, storefrontA1Unregistered, adminA1],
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
          createdBy,
        ],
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
          `INSERT INTO apps_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'business', $4::uuid, 'active', $2::uuid)`,
          [tenantId, actorId, permissionId, businessId],
        );
      }
    };
    await grant(tenantA, adminA1, businessA1, ALL_APPS_PERMISSIONS);
    await grant(tenantA, placementsA1, businessA1, ["apps.catalogue.read", "apps.placements.manage"]);
    await grant(tenantA, publisherA1, businessA1, ["apps.catalogue.read", "apps.publish"]);
    await grant(tenantA, installerA1, businessA1, ["apps.catalogue.read", "apps.install"]);
    await grant(tenantA, viewerA1, businessA1, ["apps.catalogue.read"]);
    await grant(tenantA, adminA2, businessA2, ALL_APPS_PERMISSIONS);
    await grant(tenantB, adminB1, businessB1, ALL_APPS_PERMISSIONS);
    await admin.query("COMMIT");
    await admin.query("SET session_replication_role = origin");
  }

  const http = () => request(app.getHttpServer());

  function signedStorefrontHeaders(
    label: string,
    method: "GET" | "POST",
    path: string,
    body: unknown = null,
  ) {
    const credential = credentials.get(label)!;
    signedCounter += 1;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = `w${signedCounter.toString().padStart(15, "0")}`;
    const canonical = canonicalRequest({ method, path, timestamp, nonce, body });
    return {
      "x-storefront-key": credential.keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(credential.secret, canonical),
      "x-forwarded-for": `198.51.100.${(signedCounter % 200) + 1}`,
    };
  }

  function deploymentRequest(label: string) {
    const path = "/api/v1/storefront/apps/deployments";
    const req = http().get(path);
    for (const [key, value] of Object.entries(
      signedStorefrontHeaders(label, "GET", path, null),
    )) {
      req.set(key, value);
    }
    return req;
  }

  it("registers storefront-backed channels with validated capabilities and business association", async () => {
    const storefronts = await http()
      .get(`/api/v1/apps/storefronts?businessId=${businessA1}`)
      .set(authHeaders(placementsA1, tenantA))
      .expect(200);
    expect(storefronts.body.map((row: { id: string }) => row.id).sort()).toEqual(
      [storefrontA1, storefrontA1b, storefrontA1Unregistered].sort(),
    );
    expect(
      storefronts.body.find((row: { id: string }) => row.id === storefrontA1),
    ).toMatchObject({
      name: "Alpha Events Website",
      primaryDomain: "alpha-events.example.test",
      registeredChannelId: null,
    });

    const adapters = await http()
      .get(`/api/v1/apps/channel-adapters?businessId=${businessA1}`)
      .set(authHeaders(placementsA1, tenantA))
      .expect(200);
    expect(adapters.body.map((row: { code: string }) => row.code).sort()).toEqual([
      "bomi_shared_storefront",
      "dsams_nextjs",
    ]);
    expect(adapters.body[0].supportedPlacementTypes).toHaveLength(5);

    await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(viewerA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page"],
      })
      .expect(403);

    await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1,
        adapterCode: "not_approved",
        supportedPlacementTypes: ["dedicated_page"],
      })
      .expect(400);

    await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["not_a_placement_type"],
      })
      .expect(400);

    const registered = await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page", "navigation_item", "contextual_action"],
      })
      .expect(201);
    channelA1 = registered.body.id;
    expect(registered.body).toMatchObject({
      businessId: businessA1,
      businessName: "Alpha Events",
      storefrontId: storefrontA1,
      storefrontName: "Alpha Events Website",
      storefrontSlug: "alpha-events",
      primaryDomain: "alpha-events.example.test",
      channelType: "storefront",
      adapterCode: "dsams_nextjs",
      status: "active",
      supportedPlacementTypes: ["contextual_action", "dedicated_page", "navigation_item"],
    });

    await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page"],
      })
      .expect(409);

    const secondChannel = await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA1b,
        adapterCode: "bomi_shared_storefront",
        supportedPlacementTypes: ["navigation_item"],
      })
      .expect(201);
    channelA1b = secondChannel.body.id;
    expect(secondChannel.body.supportedPlacementTypes).toEqual(["navigation_item"]);

    // Cross-business storefront cannot be attached to another business.
    await http()
      .post("/api/v1/apps/channels")
      .set(authHeaders(adminA1, tenantA))
      .send({
        businessId: businessA1,
        storefrontId: storefrontA2,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page"],
      })
      .expect(404);

    channelA2 = (
      await http()
        .post("/api/v1/apps/channels")
        .set(authHeaders(adminA2, tenantA))
        .send({
          businessId: businessA2,
          storefrontId: storefrontA2,
          adapterCode: "dsams_nextjs",
          supportedPlacementTypes: ["dedicated_page", "navigation_item"],
        })
        .expect(201)
    ).body.id;
    channelB1 = (
      await http()
        .post("/api/v1/apps/channels")
        .set(authHeaders(adminB1, tenantB))
        .send({
          businessId: businessB1,
          storefrontId: storefrontB1,
          adapterCode: "dsams_nextjs",
          supportedPlacementTypes: ["dedicated_page"],
        })
        .expect(201)
    ).body.id;

    const channelsA1 = await http()
      .get(`/api/v1/apps/channels?businessId=${businessA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(channelsA1.body.map((row: { storefrontId: string }) => row.storefrontId).sort()).toEqual(
      [storefrontA1, storefrontA1b].sort(),
    );
    const channelsA2 = await http()
      .get(`/api/v1/apps/channels?businessId=${businessA2}`)
      .set(authHeaders(adminA2, tenantA))
      .expect(200);
    expect(channelsA2.body.map((row: { id: string }) => row.id)).toEqual([channelA2]);
  });

  it("installs and activates applications without publishing placements and authenticates deployment requests", async () => {
    const install = async (
      userId: string,
      tenantId: string,
      businessId: string,
      platform = "dsams",
    ) => {
      const created = await http()
        .post("/api/v1/apps/installations")
        .set(authHeaders(userId, tenantId))
        .send({
          businessId,
          appKey: "bomi.moments",
          config: { retentionDays: 30 },
          changeReason: `${platform} install`,
        })
        .expect(201);
      const activated = await http()
        .post(`/api/v1/apps/installations/${created.body.id}/activate`)
        .set(authHeaders(userId, tenantId))
        .send({})
        .expect(200);
      expect(activated.body.status).toBe("active");
      return created.body.id as string;
    };
    installationA1 = await install(adminA1, tenantA, businessA1);
    installationA2 = await install(adminA2, tenantA, businessA2);
    installationB1 = await install(adminB1, tenantB, businessB1);

    const deployments = await deploymentRequest("sfA1").expect(200);
    expect(deployments.body).toMatchObject({
      contractVersion: "v1",
      channel: {
        id: channelA1,
        channelType: "storefront",
        adapterCode: "dsams_nextjs",
        name: "Alpha Events Website",
        storefrontId: storefrontA1,
        slug: "alpha-events",
      },
      placements: [],
    });

    await http().get("/api/v1/storefront/apps/deployments").expect(401);
    await http()
      .get("/api/v1/storefront/apps/deployments")
      .set("x-storefront-key", "sf_0000000000000000")
      .set("x-storefront-timestamp", String(Math.floor(Date.now() / 1000)))
      .set("x-storefront-nonce", "w000000000000001")
      .set("x-storefront-signature", "0".repeat(64))
      .expect(401);
    const path = "/api/v1/storefront/apps/deployments";
    const headers = signedStorefrontHeaders("sfA1", "GET", path, null);
    await http()
      .get(path)
      .set({ ...headers, "x-storefront-signature": "0".repeat(64) })
      .expect(401);

    const unregistered = await deploymentRequest("sfA1unregistered").expect(404);
    expect(unregistered.body.code).toBe("app_channel_not_registered");
  });

  it("validates placement compatibility, hides drafts and enforces permission separation", async () => {
    await http()
      .post("/api/v1/apps/placements")
      .set(authHeaders(installerA1, tenantA))
      .send({
        installationId: installationA1,
        channelId: channelA1,
        placementType: "dedicated_page",
        name: "Unauthorized placement",
      })
      .expect(403);

    const incompatible = await http()
      .post("/api/v1/apps/placements")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        installationId: installationA1,
        channelId: channelA1b,
        placementType: "dedicated_page",
        name: "Not supported by channel capability",
      })
      .expect(400);
    expect(incompatible.body.code).toBe("placement_not_compatible");

    const draft = await http()
      .post("/api/v1/apps/placements")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        installationId: installationA1,
        channelId: channelA1,
        placementType: "dedicated_page",
        name: "Events page",
      })
      .expect(201);
    placementA1Draft = draft.body.id;
    expect(draft.body).toMatchObject({
      businessId: businessA1,
      installationId: installationA1,
      channelId: channelA1,
      appKey: "bomi.moments",
      placementType: "dedicated_page",
      status: "draft",
      version: 0,
      publicConfig: {},
    });

    expect((await deploymentRequest("sfA1").expect(200)).body.placements).toEqual([]);

    const badPath = await http()
      .patch(`/api/v1/apps/placements/${placementA1Draft}/config`)
      .set(authHeaders(placementsA1, tenantA))
      .send({ publicConfig: { path: "https://evil.example", title: "Events" } })
      .expect(400);
    expect(badPath.body.code).toBe("placement_configuration_invalid");

    const unknownKey = await http()
      .patch(`/api/v1/apps/placements/${placementA1Draft}/config`)
      .set(authHeaders(placementsA1, tenantA))
      .send({
        publicConfig: { path: "/events", title: "Events", unexpected: "x" },
      })
      .expect(400);
    expect(unknownKey.body.code).toBe("placement_configuration_invalid");

    const secretKey = await http()
      .patch(`/api/v1/apps/placements/${placementA1Draft}/config`)
      .set(authHeaders(placementsA1, tenantA))
      .send({
        publicConfig: { path: "/events", title: "Events" },
        internalConfig: { internalNote: "note", apiSecret: "must-not-store" },
      })
      .expect(400);
    expect(secretKey.body.code).toBe("placement_configuration_invalid");

    const configured = await http()
      .patch(`/api/v1/apps/placements/${placementA1Draft}/config`)
      .set(authHeaders(placementsA1, tenantA))
      .send({
        publicConfig: {
          path: "/events",
          title: "Events",
          description: "Guest galleries and uploads",
        },
        internalConfig: { internalNote: "operator-only-note", cacheSeconds: 45 },
        changeReason: "Initial placement config",
      })
      .expect(200);
    expect(configured.body).toMatchObject({
      status: "configured",
      version: 1,
      publicConfig: {
        path: "/events",
        title: "Events",
        description: "Guest galleries and uploads",
      },
      internalConfig: { internalNote: "operator-only-note", cacheSeconds: 45 },
    });
    expect(configured.body.versions).toHaveLength(1);

    expect((await deploymentRequest("sfA1").expect(200)).body.placements).toEqual([]);

    await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/publish`)
      .set(authHeaders(placementsA1, tenantA))
      .send({})
      .expect(403);

    const ready = await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/ready`)
      .set(authHeaders(placementsA1, tenantA))
      .send({ reason: "Review complete" })
      .expect(200);
    expect(ready.body.status).toBe("ready_for_publication");

    await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/publish`)
      .set(authHeaders(placementsA1, tenantA))
      .send({})
      .expect(403);

    expect((await deploymentRequest("sfA1").expect(200)).body.placements).toEqual([]);

    const createNavigation = async (
      userId: string,
      tenantId: string,
      installationId: string,
      channelId: string,
      name: string,
      label: string,
      href: string,
      position: number,
    ) =>
      (
        await http()
          .post("/api/v1/apps/placements")
          .set(authHeaders(userId, tenantId))
          .send({
            installationId,
            channelId,
            placementType: "navigation_item",
            name,
            publicConfig: { label, href, position },
          })
          .expect(201)
      ).body.id as string;
    placementA1Nav = await createNavigation(
      placementsA1,
      tenantA,
      installationA1,
      channelA1,
      "Events navigation item",
      "Events",
      "/events",
      20,
    );
    placementA1bNav = await createNavigation(
      placementsA1,
      tenantA,
      installationA1,
      channelA1b,
      "Catering events navigation item",
      "Catering events",
      "/catering-events",
      30,
    );

    await http()
      .post(`/api/v1/apps/placements/${placementA1Nav}/ready`)
      .set(authHeaders(placementsA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .post(`/api/v1/apps/placements/${placementA1bNav}/ready`)
      .set(authHeaders(placementsA1, tenantA))
      .send({})
      .expect(200);

    const createdA2 = await http()
      .post("/api/v1/apps/placements")
      .set(authHeaders(adminA2, tenantA))
      .send({
        installationId: installationA2,
        channelId: channelA2,
        placementType: "dedicated_page",
        name: "Catering events page",
        publicConfig: { path: "/catering-events", title: "Catering Events" },
      })
      .expect(201);
    placementA2 = createdA2.body.id;
    await http()
      .post(`/api/v1/apps/placements/${placementA2}/ready`)
      .set(authHeaders(adminA2, tenantA))
      .send({})
      .expect(200);
  });

  it("publishes authorized placements and projects only safe public configuration", async () => {
    const published = await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({ reason: "Approved for website" })
      .expect(200);
    expect(published.body).toMatchObject({
      status: "published",
      version: 1,
      publicConfig: {
        path: "/events",
        title: "Events",
        description: "Guest galleries and uploads",
      },
      internalConfig: { internalNote: "operator-only-note", cacheSeconds: 45 },
    });
    expect(published.body.publishedAt).toBeTruthy();

    await http()
      .post(`/api/v1/apps/placements/${placementA1Nav}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .post(`/api/v1/apps/placements/${placementA1bNav}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .post(`/api/v1/apps/placements/${placementA2}/publish`)
      .set(authHeaders(adminA2, tenantA))
      .send({})
      .expect(200);

    const deploymentA1 = await deploymentRequest("sfA1").expect(200);
    expect(deploymentA1.body.placements).toHaveLength(2);
    expect(deploymentA1.body.placements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          placementId: placementA1Draft,
          placementType: "dedicated_page",
          name: "Events page",
          placementVersion: 1,
          publicConfig: {
            path: "/events",
            title: "Events",
            description: "Guest galleries and uploads",
          },
          app: {
            appKey: "bomi.moments",
            name: "BOMI Moments",
            version: "1.0.0",
            contractVersion: "v1",
            iconAsset: null,
          },
        }),
        expect.objectContaining({
          placementId: placementA1Nav,
          placementType: "navigation_item",
          placementVersion: 1,
          publicConfig: { label: "Events", href: "/events", position: 20 },
        }),
      ]),
    );
    const rawA1 = JSON.stringify(deploymentA1.body);
    expect(rawA1).not.toContain("internalNote");
    expect(rawA1).not.toContain("operator-only-note");
    expect(rawA1).not.toContain("cacheSeconds");
    expect(rawA1).not.toContain("internalConfig");
    expect(rawA1).not.toContain(placementA1bNav);
    expect(rawA1).not.toContain(placementA2);

    const deploymentA1b = await deploymentRequest("sfA1b").expect(200);
    expect(deploymentA1b.body.channel.adapterCode).toBe("bomi_shared_storefront");
    expect(deploymentA1b.body.placements.map((row: { placementId: string }) => row.placementId)).toEqual([
      placementA1bNav,
    ]);
    expect(JSON.stringify(deploymentA1b.body)).not.toContain(placementA1Draft);
    expect(JSON.stringify(deploymentA1b.body)).not.toContain(placementA1Nav);

    const deploymentA2 = await deploymentRequest("sfA2").expect(200);
    expect(deploymentA2.body.placements.map((row: { placementId: string }) => row.placementId)).toEqual([
      placementA2,
    ]);
    expect(JSON.stringify(deploymentA2.body)).not.toContain(placementA1Draft);

    const deploymentB1 = await deploymentRequest("sfB1").expect(200);
    expect(deploymentB1.body.placements).toEqual([]);
  });

  it("enforces suspension, unpublishing, configuration versioning and installation independence", async () => {
    const suspended = await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/suspend`)
      .set(authHeaders(publisherA1, tenantA))
      .send({ reason: "Temporary hold" })
      .expect(200);
    expect(suspended.body.status).toBe("suspended");
    expect(suspended.body.suspendedAt).toBeTruthy();

    const afterSuspend = await deploymentRequest("sfA1").expect(200);
    expect(afterSuspend.body.placements.map((row: { placementId: string }) => row.placementId)).toEqual([
      placementA1Nav,
    ]);

    const resumed = await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({ reason: "Resume" })
      .expect(200);
    expect(resumed.body.status).toBe("published");

    // Suspending the installation removes public placements without deleting or unpublishing them.
    await http()
      .post(`/api/v1/apps/installations/${installationA1}/suspend`)
      .set(authHeaders(adminA1, tenantA))
      .send({ reason: "Installation pause" })
      .expect(200);
    expect((await deploymentRequest("sfA1").expect(200)).body.placements).toEqual([]);
    const placementWhileInstallationSuspended = await http()
      .get(`/api/v1/apps/placements/${placementA1Draft}`)
      .set(authHeaders(placementsA1, tenantA))
      .expect(200);
    expect(placementWhileInstallationSuspended.body.status).toBe("published");
    await http()
      .post(`/api/v1/apps/installations/${installationA1}/reactivate`)
      .set(authHeaders(adminA1, tenantA))
      .send({})
      .expect(200);
    expect((await deploymentRequest("sfA1").expect(200)).body.placements).toHaveLength(2);

    await http()
      .post(`/api/v1/apps/placements/${placementA1Nav}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({})
      .expect(409);

    const unpublished = await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/unpublish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({ reason: "Remove from website" })
      .expect(200);
    expect(unpublished.body.status).toBe("unpublished");

    const afterUnpublish = await deploymentRequest("sfA1").expect(200);
    expect(afterUnpublish.body.placements.map((row: { placementId: string }) => row.placementId)).toEqual([
      placementA1Nav,
    ]);
    const installationStillActive = await http()
      .get(`/api/v1/apps/installations/${installationA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(installationStillActive.body.status).toBe("active");

    const reconfigured = await http()
      .patch(`/api/v1/apps/placements/${placementA1Draft}/config`)
      .set(authHeaders(placementsA1, tenantA))
      .send({
        publicConfig: {
          path: "/events",
          title: "Events & Moments",
          description: "Updated public description",
        },
        changeReason: "Refresh copy",
      })
      .expect(200);
    expect(reconfigured.body.status).toBe("configured");
    expect(reconfigured.body.version).toBe(2);
    expect(reconfigured.body.versions.map((row: { version: number }) => row.version)).toEqual([
      2, 1,
    ]);
    expect(reconfigured.body.internalConfig).toEqual({
      internalNote: "operator-only-note",
      cacheSeconds: 45,
    });
    expect(reconfigured.body.publicConfig.title).toBe("Events & Moments");

    await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/ready`)
      .set(authHeaders(placementsA1, tenantA))
      .send({})
      .expect(200);
    await http()
      .post(`/api/v1/apps/placements/${placementA1Draft}/publish`)
      .set(authHeaders(publisherA1, tenantA))
      .send({})
      .expect(200);
    const republished = await deploymentRequest("sfA1").expect(200);
    const dedicated = republished.body.placements.find(
      (row: { placementId: string }) => row.placementId === placementA1Draft,
    );
    expect(dedicated).toMatchObject({
      placementVersion: 2,
      publicConfig: {
        path: "/events",
        title: "Events & Moments",
        description: "Updated public description",
      },
    });
    expect(JSON.stringify(republished.body)).not.toContain("operator-only-note");

    // Disabling the channel capability removes the published placement from the public contract.
    const capabilitiesUpdated = await http()
      .patch(`/api/v1/apps/channels/${channelA1b}/capabilities`)
      .set(authHeaders(placementsA1, tenantA))
      .send({ supportedPlacementTypes: ["dedicated_page"] })
      .expect(200);
    expect(capabilitiesUpdated.body.supportedPlacementTypes).toEqual(["dedicated_page"]);
    expect((await deploymentRequest("sfA1b").expect(200)).body.placements).toEqual([]);
    await http()
      .patch(`/api/v1/apps/channels/${channelA1b}/capabilities`)
      .set(authHeaders(placementsA1, tenantA))
      .send({ supportedPlacementTypes: ["navigation_item", "dedicated_page"] })
      .expect(200);
    expect((await deploymentRequest("sfA1b").expect(200)).body.placements).toHaveLength(1);
  });

  it("enforces RLS, immutability, privilege boundaries and audit history", async () => {
    const rls = await admin.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])
        ORDER BY c.relname`,
      [[
        "app_channel_adapters",
        "app_channels",
        "app_channel_placement_capabilities",
        "app_placements",
        "app_placement_versions",
        "app_placement_events",
      ]],
    );
    expect(rls.rows).toHaveLength(6);
    expect(rls.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);

    const rlsSession = async <T>(
      tenantId: string,
      userId: string,
      work: (client: Client) => Promise<T>,
      extras: Record<string, string> = {},
    ): Promise<T> => {
      await admin.query("BEGIN");
      await admin.query("SET LOCAL ROLE bomi_app");
      await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
      await admin.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
      for (const [key, value] of Object.entries(extras)) {
        await admin.query("SELECT set_config($1, $2, true)", [key, value]);
      }
      try {
        const result = await work(admin);
        await admin.query("COMMIT");
        return result;
      } catch (error) {
        await admin.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
    };

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query(
          `INSERT INTO app_channel_adapters (code, name, description)
           VALUES ('custom_app_adapter', 'Forbidden', 'Forbidden')`,
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query("DELETE FROM app_placements WHERE id = $1::uuid", [placementA1Draft]),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query(
          `UPDATE app_placement_versions
              SET public_config = '{"path":"/hacked","title":"Hacked"}'::jsonb
            WHERE placement_id = $1::uuid`,
          [placementA1Draft],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    // Database trigger rejects incompatible placement inserts even for a privileged app user.
    await expect(
      rlsSession(tenantA, placementsA1, (client) =>
        client.query(
          `INSERT INTO app_placements
             (tenant_id, business_id, installation_id, channel_id, name, placement_type, status, version, created_by)
           VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid,
                   'Forbidden type', 'page_section', 'draft', 0, $4::uuid)`,
          [businessA1, installationA1, channelA1b, placementsA1],
        ),
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // Channel registration trigger rejects a storefront from another business.
    await admin.query("BEGIN");
    try {
      await admin.query("SET session_replication_role = origin");
      await expect(
        admin.query(
          `INSERT INTO app_channels
             (tenant_id, business_id, storefront_id, channel_type, adapter_code, status, registered_by)
           VALUES ($1::uuid, $2::uuid, $3::uuid, 'storefront', 'dsams_nextjs', 'active', $4::uuid)`,
          [tenantA, businessA2, storefrontA1, adminA1],
        ),
      ).rejects.toMatchObject({ code: "23514" });
    } finally {
      await admin.query("ROLLBACK");
    }

    // Signed-storefront session sees only published visible placements (not drafts).
    const draftForVisibility = await http()
      .post("/api/v1/apps/placements")
      .set(authHeaders(placementsA1, tenantA))
      .send({
        installationId: installationA1,
        channelId: channelA1,
        placementType: "contextual_action",
        name: "Draft contextual action",
      })
      .expect(201);
    expect(draftForVisibility.body.status).toBe("draft");
    const sessionVisible = await rlsSession(
      tenantA,
      adminA1,
      async (client) => {
        await client.query("SELECT set_config('bomi.user_account_id', '', true)");
        await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [storefrontA1]);
        await client.query("SELECT set_config('bomi.storefront_auth', 'on', true)");
        return client.query<{ id: string; status: string }>(
          "SELECT id, status FROM app_placements ORDER BY id",
        );
      },
      {},
    );
    expect(sessionVisible.rows.every((row) => row.status === "published")).toBe(true);
    expect(sessionVisible.rows.map((row) => row.id)).not.toContain(draftForVisibility.body.id);

    const audit = await admin.query<{ action: string; payload: Record<string, unknown> }>(
      `SELECT action, payload FROM audit_events
        WHERE tenant_id = $1::uuid
          AND object_type IN ('app_channel', 'app_placement')
        ORDER BY occurred_at, id`,
      [tenantA],
    );
    const actions = new Set(audit.rows.map((row) => row.action));
    for (const expected of [
      "app.channel_registered",
      "app.channel_capabilities_updated",
      "app.placement_created",
      "app.placement_config_updated",
      "app.placement_ready",
      "app.placement_published",
      "app.placement_suspended",
      "app.placement_unpublished",
    ]) {
      expect(actions.has(expected)).toBe(true);
    }
    const publishedAudit = audit.rows.find((row) => row.action === "app.placement_published");
    expect(publishedAudit?.payload).toMatchObject({
      businessId: businessA1,
      installationId: installationA1,
      channelId: channelA1,
      placementType: "dedicated_page",
    });

    const detail = await http()
      .get(`/api/v1/apps/placements/${placementA1Draft}`)
      .set(authHeaders(placementsA1, tenantA))
      .expect(200);
    const eventTypes = new Set(detail.body.events.map((event: { eventType: string }) => event.eventType));
    for (const expected of ["created", "configured", "ready", "published", "suspended", "unpublished"]) {
      expect(eventTypes.has(expected)).toBe(true);
    }
  });
});
