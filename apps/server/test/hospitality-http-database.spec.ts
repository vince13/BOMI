import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "h09h09h0-9h09-4h09-8h09-h09h09h09h00";
const business = "h09h09h0-9h09-4h09-8h09-h09h09h09h02";
const legalEntity = "h09h09h0-9h09-4h09-8h09-h09h09h09h01";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "33333333-3333-4333-8333-333333333333";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const secret = "hospitality-http-pg-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const scope = { scopeType: "business", scopeId: business };

const grants = {
  hospitality_permission_grants: [
    "hospitality.read",
    "hospitality.manage_rooms",
    "hospitality.record_reservation",
    "hospitality.record_guest",
  ],
} as const;

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const authorizationA = () => `Bearer ${token(subjectA)}`;
const authorizationB = () => `Bearer ${token(subjectB)}`;

dbDescribe("Hospitality HTTP APIs over disposable PostgreSQL (IMPL-012 Release 1)", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed(admin);
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  function post(path: string, body: Record<string, unknown>, authorization = authorizationA()) {
    return request(app.getHttpServer())
      .post(path)
      .set("authorization", authorization)
      .set("x-tenant-id", tenant)
      .send(body);
  }

  it("creates room category, room, and guest with hospitality grants", async () => {
    const category = await post("/api/v1/hospitality/room-categories", {
      name: "Standard",
      ...scope,
    }).expect(201);
    expect(category.body.ok).toBe(true);

    const room = await post("/api/v1/hospitality/rooms", {
      categoryId: category.body.id,
      roomNumber: "12A",
      occupancy: 2,
      ...scope,
    }).expect(201);

    const guest = await post("/api/v1/hospitality/guests", {
      displayName: "Sam Guest",
      ...scope,
    }).expect(201);

    const list = await request(app.getHttpServer())
      .get("/api/v1/operational/hosp/guests")
      .query({ scopeType: "business", scopeId: business, limit: 20, offset: 0 })
      .set("authorization", authorizationA())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(list.body.some((row: { id?: string }) => row.id === guest.body.id)).toBe(true);

    const reservation = await post("/api/v1/hospitality/reservations", {
      guestId: guest.body.id,
      roomId: room.body.id,
      arrivesOn: "2026-06-01",
      departsOn: "2026-06-03",
      guestCount: 2,
      quotedAmount: "120.00",
      currencyCode: "USD",
      sourceLabel: "Walk-in",
      ...scope,
    }).expect(201);
    expect(reservation.body.ok).toBe(true);
  });

  it("refuses hospitality writes for actor B without grants", async () => {
    await post(
      "/api/v1/hospitality/guests",
      { displayName: "Blocked", ...scope },
      authorizationB(),
    ).expect(403);
  });
});

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      "INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'HOSP-HTTP', 'active')",
      [tenant],
    );
    await admin.query(
      "INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active')",
      [tenant, userA, userB],
    );
    await admin.query(
      "INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'Legal', 'active', $3)",
      [legalEntity, tenant, userA],
    );
    await admin.query(
      "INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Hotel', 'active', $4)",
      [business, tenant, legalEntity, userA],
    );
    await admin.query(
      "INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id) VALUES ($1, 'hospitality', 'business', $2, 'active', $3)",
      [tenant, business, userA],
    );
    for (const [table, codes] of Object.entries(grants)) {
      for (const code of codes) {
        await admin.query(
          `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           SELECT $1, $2, permission.id, 'business', $3, 'active', $2 FROM permissions AS permission WHERE permission.code = $4`,
          [tenant, userA, business, code],
        );
      }
    }
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}