/**
 * BOMI App Hub WP01 — Integration ecosystem foundation.
 * Disposable PostgreSQL + real NestJS HTTP + direct RLS/privilege verification.
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenantA = "a4990001-0000-4000-8000-000000000001";
const tenantB = "b4990001-0000-4000-8000-000000000001";
const legalA = "a4990001-0000-4000-8000-000000000010";
const legalB = "b4990001-0000-4000-8000-000000000010";
const businessA1 = "a4990001-0000-4000-8000-0000000000a1";
const businessA2 = "a4990001-0000-4000-8000-0000000000a2";
const businessB1 = "b4990001-0000-4000-8000-0000000000b1";

const adminA1 = "a4991001-0000-4000-8000-000000000001";
const managerA1 = "a4991001-0000-4000-8000-000000000002";
const installerOnlyA1 = "a4991001-0000-4000-8000-000000000003";
const viewerA1 = "a4991001-0000-4000-8000-000000000004";
const adminA2 = "a4991001-0000-4000-8000-000000000005";
const adminB1 = "b4991001-0000-4000-8000-000000000001";
const noPermA1 = "a4991001-0000-4000-8000-000000000006";

const subjectAdminA1 = "a4992001-0000-4000-8000-000000000001";
const subjectManagerA1 = "a4992001-0000-4000-8000-000000000002";
const subjectInstallerOnlyA1 = "a4992001-0000-4000-8000-000000000003";
const subjectViewerA1 = "a4992001-0000-4000-8000-000000000004";
const subjectAdminA2 = "a4992001-0000-4000-8000-000000000005";
const subjectAdminB1 = "b4992001-0000-4000-8000-000000000001";
const subjectNoPermA1 = "a4992001-0000-4000-8000-000000000006";

const subjectByUser: Record<string, string> = {
  [adminA1]: subjectAdminA1,
  [managerA1]: subjectManagerA1,
  [installerOnlyA1]: subjectInstallerOnlyA1,
  [viewerA1]: subjectViewerA1,
  [adminA2]: subjectAdminA2,
  [adminB1]: subjectAdminB1,
  [noPermA1]: subjectNoPermA1,
};

const secret = process.env.SUPABASE_JWT_SECRET ?? "app-hub-wp01-test-secret";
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

const ALL_APPS_PERMISSIONS = [
  "apps.catalogue.read",
  "apps.install",
  "apps.manage",
  "apps.configure",
  "apps.placements.manage",
  "apps.publish",
  "apps.uninstall",
] as const;

describeDb("BOMI App Hub WP01 — foundation", () => {
  let app: INestApplication;
  let admin: Client;
  let permissionIds = new Map<string, string>();
  let a1InstallationId = "";
  let a2InstallationId = "";
  let b1InstallationId = "";
  let uninstalledInstallationId = "";

  jest.setTimeout(180_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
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

    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
         ($1, 'App Hub Tenant A', 'active'),
         ($2, 'App Hub Tenant B', 'active')`,
      [tenantA, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES
         ($1, $8, 'active'), ($2, $9, 'active'), ($3, $10, 'active'),
         ($4, $11, 'active'), ($5, $12, 'active'), ($6, $13, 'active'), ($7, $14, 'active')`,
      [
        adminA1,
        managerA1,
        installerOnlyA1,
        viewerA1,
        adminA2,
        adminB1,
        noPermA1,
        subjectAdminA1,
        subjectManagerA1,
        subjectInstallerOnlyA1,
        subjectViewerA1,
        subjectAdminA2,
        subjectAdminB1,
        subjectNoPermA1,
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
        managerA1,
        installerOnlyA1,
        viewerA1,
        adminA2,
        noPermA1,
        adminB1,
      ],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
         ($1, $2, 'App Hub Tenant A Ltd', 'active', $3),
         ($4, $5, 'App Hub Tenant B Ltd', 'active', $6)`,
      [legalA, tenantA, adminA1, legalB, tenantB, adminB1],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
         ($1, $2, $3, 'Alpha Kitchen', 'active', $4),
         ($5, $2, $3, 'Alpha Catering', 'active', $4),
         ($6, $7, $8, 'Beta Bakery', 'active', $9)`,
      [businessA1, tenantA, legalA, adminA1, businessA2, businessB1, tenantB, legalB, adminB1],
    );
    const grant = async (tenantId: string, actorId: string, businessId: string, codes: readonly string[]) => {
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
    await grant(tenantA, managerA1, businessA1, ALL_APPS_PERMISSIONS.filter((code) => code !== "apps.uninstall"));
    await grant(tenantA, installerOnlyA1, businessA1, ["apps.catalogue.read", "apps.install"]);
    await grant(tenantA, viewerA1, businessA1, ["apps.catalogue.read"]);
    await grant(tenantA, adminA2, businessA2, ALL_APPS_PERMISSIONS);
    await grant(tenantB, adminB1, businessB1, ALL_APPS_PERMISSIONS);
    await admin.query("COMMIT");
    await admin.query("SET session_replication_role = origin");
  }

  const http = () => request(app.getHttpServer());

  it("lists the seeded BOMI Moments catalogue only for authorized actors", async () => {
    const ok = await http()
      .get(`/api/v1/apps/catalogue?businessId=${businessA1}`)
      .set(authHeaders(viewerA1, tenantA))
      .expect(200);
    expect(ok.body).toHaveLength(1);
    expect(ok.body[0]).toMatchObject({
      appKey: "bomi.moments",
      name: "BOMI Moments",
      origin: "bomi_native",
      availabilityStatus: "available",
      lifecycleStatus: "published",
      supportedChannels: ["storefront"],
    });
    expect(ok.body[0].currentVersion).toMatchObject({
      version: "1.0.0",
      lifecycleStatus: "published",
      isCurrent: true,
      configSchemaRef: "bomi.moments.config.v1",
      configSchemaVersion: 1,
      supportedPlacementTypes: ["dedicated_page", "navigation_item", "contextual_action"],
    });

    await http()
      .get(`/api/v1/apps/catalogue?businessId=${businessA1}`)
      .set(authHeaders(noPermA1, tenantA))
      .expect(403);
    await http()
      .get(`/api/v1/apps/catalogue?businessId=${businessA1}`)
      .set(authHeaders(adminA1, tenantA, businessA2))
      .expect(403);

    // App-only grants contribute to operating-business discovery.
    const contexts = await http()
      .get("/api/v1/auth/operating-contexts")
      .set(authHeaders(managerA1, tenantA))
      .expect(200);
    expect(contexts.body.some((row: { businessId: string }) => row.businessId === businessA1)).toBe(
      true,
    );
    expect(contexts.body.some((row: { businessId: string }) => row.businessId === businessA2)).toBe(
      false,
    );
  });

  it("rejects installation by unauthorized actors and installs independently per business", async () => {
    await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(viewerA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments" })
      .expect(403);
    await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(noPermA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments" })
      .expect(403);
    await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(installerOnlyA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments", config: { retentionDays: 30 } })
      .expect(403);

    const installedA1 = await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(installerOnlyA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments" })
      .expect(201);
    a1InstallationId = installedA1.body.id;
    expect(installedA1.body).toMatchObject({
      appKey: "bomi.moments",
      businessId: businessA1,
      installedVersion: "1.0.0",
      status: "installed",
      currentConfigVersion: null,
      updateAvailable: false,
    });
    expect(installedA1.body.events.map((event: { eventType: string }) => event.eventType)).toEqual([
      "installed",
    ]);

    await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(installerOnlyA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments" })
      .expect(409);

    await expect(
      http()
        .get(`/api/v1/apps/installations?businessId=${businessA1}`)
        .set(authHeaders(installerOnlyA1, tenantA)),
    ).resolves.toMatchObject({ status: 403 });

    const installedA2 = await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(adminA2, tenantA))
      .send({
        businessId: businessA2,
        appKey: "bomi.moments",
        config: {
          defaultGalleryVisibility: "public",
          uploadMaxBytes: 4 * 1024 * 1024,
          allowedImageTypes: ["image/jpeg"],
          guestUploadsEnabledByDefault: false,
          retentionDays: 30,
          brandDisplayName: "Alpha Catering Events",
        },
        changeReason: "Initial catering configuration",
      })
      .expect(201);
    a2InstallationId = installedA2.body.id;
    expect(installedA2.body).toMatchObject({
      businessId: businessA2,
      status: "configured",
      currentConfigVersion: 1,
    });
    expect(installedA2.body.currentConfig).toEqual({
      defaultGalleryVisibility: "public",
      uploadMaxBytes: 4 * 1024 * 1024,
      allowedImageTypes: ["image/jpeg"],
      guestUploadsEnabledByDefault: false,
      retentionDays: 30,
      brandDisplayName: "Alpha Catering Events",
    });
    expect(installedA2.body.id).not.toBe(installedA1.body.id);

    const installedB1 = await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(adminB1, tenantB))
      .send({ businessId: businessB1, appKey: "bomi.moments" })
      .expect(201);
    b1InstallationId = installedB1.body.id;
    expect(installedB1.body.tenantId).toBe(tenantB);
  });

  it("enforces configuration validation, versioning, and business isolation", async () => {
    await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(installerOnlyA1, tenantA))
      .send({ config: { retentionDays: 20 } })
      .expect(403);

    const invalid = await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 20, notAllowed: true } })
      .expect(400);
    expect(invalid.body.code).toBe("configuration_invalid");

    const tooLarge = await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { uploadMaxBytes: 40 * 1024 * 1024 } })
      .expect(400);
    expect(tooLarge.body.code).toBe("configuration_invalid");

    const stillInstalled = await http()
      .get(`/api/v1/apps/installations/${a1InstallationId}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(stillInstalled.body.status).toBe("installed");
    expect(stillInstalled.body.configVersions).toHaveLength(0);

    const configured = await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({
        config: { retentionDays: 45, uploadMaxBytes: 6 * 1024 * 1024 },
        changeReason: "Pilot settings",
      })
      .expect(200);
    expect(configured.body).toMatchObject({
      status: "configured",
      currentConfigVersion: 1,
      currentConfig: {
        defaultGalleryVisibility: "restricted",
        uploadMaxBytes: 6 * 1024 * 1024,
        allowedImageTypes: ["image/jpeg", "image/png", "image/webp"],
        guestUploadsEnabledByDefault: true,
        retentionDays: 45,
      },
    });
    expect(configured.body.configVersions).toHaveLength(1);

    const configuredAgain = await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 60 }, changeReason: "Extend retention" })
      .expect(200);
    expect(configuredAgain.body.currentConfigVersion).toBe(2);
    expect(configuredAgain.body.configVersions.map((row: { version: number }) => row.version)).toEqual([
      2, 1,
    ]);
    expect(configuredAgain.body.configVersions[1].config.retentionDays).toBe(45);

    // A1 cannot read or modify A2's installation or configuration.
    await http()
      .get(`/api/v1/apps/installations/${a2InstallationId}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(404);
    await http()
      .patch(`/api/v1/apps/installations/${a2InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 1 } })
      .expect(404);

    const listA1 = await http()
      .get(`/api/v1/apps/installations?businessId=${businessA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(listA1.body.map((row: { id: string }) => row.id)).toEqual([a1InstallationId]);

    const listA2 = await http()
      .get(`/api/v1/apps/installations?businessId=${businessA2}`)
      .set(authHeaders(adminA2, tenantA))
      .expect(200);
    expect(listA2.body).toHaveLength(1);
    expect(listA2.body[0].currentConfig).toMatchObject({
      defaultGalleryVisibility: "public",
      retentionDays: 30,
    });
    expect(listA2.body[0].currentConfig).not.toEqual(configuredAgain.body.currentConfig);
  });

  it("enforces lifecycle transitions, permissions, upgrades and non-destructive uninstall", async () => {
    // Activation before configuration is refused.
    await http()
      .post(`/api/v1/apps/installations/${b1InstallationId}/activate`)
      .set(authHeaders(adminB1, tenantB))
      .send({})
      .expect(409);

    // Configure A1 (currently installed) then activate.
    await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 60 } })
      .expect(200);
    const activated = await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/activate`)
      .set(authHeaders(managerA1, tenantA))
      .send({ reason: "Ready for pilot" })
      .expect(200);
    expect(activated.body.status).toBe("active");

    const suspended = await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/suspend`)
      .set(authHeaders(managerA1, tenantA))
      .send({ reason: "Pause" })
      .expect(200);
    expect(suspended.body.status).toBe("suspended");
    expect(suspended.body.suspendedAt).toBeTruthy();

    await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 70 } })
      .expect(409);

    const reactivated = await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/reactivate`)
      .set(authHeaders(managerA1, tenantA))
      .send({})
      .expect(200);
    expect(reactivated.body.status).toBe("active");

    // A new published version becomes available.
    await admin.query(
      `UPDATE app_versions SET is_current = false WHERE app_id = 'b0a00000-0000-4000-8000-000000000001'`,
    );
    await admin.query(
      `INSERT INTO app_versions
         (id, app_id, version, lifecycle_status, is_current, config_schema_ref,
          config_schema_version, required_permissions, supported_placement_types, contract_version)
       VALUES
         ('b0a00000-0000-4000-8000-000000000012', 'b0a00000-0000-4000-8000-000000000001',
          '1.1.0', 'published', true, 'bomi.moments.config.v1', 1, ARRAY[]::text[],
          ARRAY['dedicated_page', 'navigation_item', 'contextual_action'], 'v1')`,
    );
    const beforeUpgrade = await http()
      .get(`/api/v1/apps/installations/${a1InstallationId}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(beforeUpgrade.body).toMatchObject({
      installedVersion: "1.0.0",
      latestVersion: "1.1.0",
      updateAvailable: true,
    });

    const upgraded = await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/upgrade`)
      .set(authHeaders(adminA1, tenantA))
      .send({ version: "1.1.0", changeReason: "Adopt current version" })
      .expect(200);
    expect(upgraded.body).toMatchObject({
      installedVersion: "1.1.0",
      latestVersion: "1.1.0",
      updateAvailable: false,
      status: "active",
    });
    expect(
      upgraded.body.events.some((event: { eventType: string }) => event.eventType === "version_changed"),
    ).toBe(true);

    // Manager lacks apps.uninstall.
    await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/uninstall`)
      .set(authHeaders(managerA1, tenantA))
      .send({})
      .expect(403);

    const uninstalled = await http()
      .post(`/api/v1/apps/installations/${a1InstallationId}/uninstall`)
      .set(authHeaders(adminA1, tenantA))
      .send({ reason: "Pilot ended" })
      .expect(200);
    expect(uninstalled.body.status).toBe("uninstalled");
    expect(uninstalled.body.uninstalledAt).toBeTruthy();
    expect(uninstalled.body.configVersions).toHaveLength(3);
    expect(
      uninstalled.body.events.map((event: { eventType: string }) => event.eventType),
    ).toEqual(
      expect.arrayContaining([
        "installed",
        "configured",
        "activated",
        "suspended",
        "reactivated",
        "version_changed",
        "uninstalled",
      ]),
    );

    await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminA1, tenantA))
      .send({ config: { retentionDays: 10 } })
      .expect(409);

    // Reinstall is allowed after a retained uninstall; both records remain.
    const reinstalled = await http()
      .post("/api/v1/apps/installations")
      .set(authHeaders(adminA1, tenantA))
      .send({ businessId: businessA1, appKey: "bomi.moments" })
      .expect(201);
    uninstalledInstallationId = a1InstallationId;
    expect(reinstalled.body.id).not.toBe(a1InstallationId);
    expect(reinstalled.body.installedVersion).toBe("1.1.0");
    expect(reinstalled.body.status).toBe("installed");

    const list = await http()
      .get(`/api/v1/apps/installations?businessId=${businessA1}`)
      .set(authHeaders(adminA1, tenantA))
      .expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.map((row: { status: string }) => row.status).sort()).toEqual([
      "installed",
      "uninstalled",
    ]);
  });

  it("isolates other tenants and enforces RLS, immutability and privilege boundaries", async () => {
    await http()
      .get(`/api/v1/apps/installations/${a1InstallationId}`)
      .set(authHeaders(adminB1, tenantB))
      .expect(404);
    await http()
      .patch(`/api/v1/apps/installations/${a1InstallationId}/config`)
      .set(authHeaders(adminB1, tenantB))
      .send({ config: { retentionDays: 5 } })
      .expect(404);
    const listB = await http()
      .get(`/api/v1/apps/installations?businessId=${businessB1}`)
      .set(authHeaders(adminB1, tenantB))
      .expect(200);
    expect(listB.body.map((row: { id: string }) => row.id)).toEqual([b1InstallationId]);

    // FORCE RLS on all App Hub tables.
    const rls = await admin.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = ANY($1::text[])
        ORDER BY c.relname`,
      [[
        "apps_permission_grants",
        "app_catalogue",
        "app_versions",
        "app_installations",
        "app_installation_config_versions",
        "app_installation_events",
      ]],
    );
    expect(rls.rows).toHaveLength(6);
    expect(rls.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);

    const rlsSession = async <T>(
      tenantId: string,
      userId: string,
      work: (client: Client) => Promise<T>,
    ): Promise<T> => {
      await admin.query("BEGIN");
      await admin.query("SET LOCAL ROLE bomi_app");
      await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
      await admin.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
      try {
        const result = await work(admin);
        await admin.query("COMMIT");
        return result;
      } catch (error) {
        await admin.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
    };

    const visibleToA1 = await rlsSession(tenantA, adminA1, async (client) =>
      client.query<{ id: string }>(
        "SELECT id FROM app_installations WHERE tenant_id = $1::uuid ORDER BY id",
        [tenantA],
      ),
    );
    expect(visibleToA1.rows.map((row) => row.id)).not.toContain(a2InstallationId);
    expect(visibleToA1.rows.map((row) => row.id)).not.toContain(b1InstallationId);

    const visibleToB = await rlsSession(tenantB, adminB1, async (client) =>
      client.query<{ id: string }>("SELECT id FROM app_installations ORDER BY id"),
    );
    expect(visibleToB.rows.map((row) => row.id)).toEqual([b1InstallationId]);

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query(
          `INSERT INTO app_catalogue (app_key, name, description, publisher, origin, category)
           VALUES ('test.forbidden', 'Forbidden', 'Forbidden', 'Test', 'bomi_native', 'Test')`,
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query("DELETE FROM app_installations WHERE id = $1::uuid", [uninstalledInstallationId]),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    await expect(
      rlsSession(tenantA, adminA1, (client) =>
        client.query(
          `UPDATE app_installation_config_versions
              SET config = '{"retentionDays":1}'::jsonb
            WHERE installation_id = $1::uuid`,
          [a1InstallationId],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    // A non-apps permission cannot be filed in apps_permission_grants.
    const financePermission = await admin.query<{ id: string }>(
      "SELECT id FROM permissions WHERE code = 'finance.read'",
    );
    await expect(
      admin.query(
        `INSERT INTO apps_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1::uuid, $2::uuid, $3::uuid, 'business', $4::uuid, 'active', $2::uuid)`,
        [tenantA, viewerA1, financePermission.rows[0]!.id, businessA1],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    // Audit history contains installation, configuration and lifecycle actions.
    const audit = await admin.query<{ action: string; payload: Record<string, unknown> }>(
      `SELECT action, payload FROM audit_events
        WHERE tenant_id = $1::uuid
          AND object_type = 'app_installation'
        ORDER BY occurred_at, id`,
      [tenantA],
    );
    const actions = new Set(audit.rows.map((row) => row.action));
    for (const expected of [
      "app.installed",
      "app.configuration_updated",
      "app.activated",
      "app.suspended",
      "app.reactivated",
      "app.version_changed",
      "app.uninstalled",
    ]) {
      expect(actions.has(expected)).toBe(true);
    }
    const installedAudit = audit.rows.find((row) => row.action === "app.installed");
    expect(installedAudit?.payload).toMatchObject({
      businessId: businessA1,
      appKey: "bomi.moments",
    });
  });
});
