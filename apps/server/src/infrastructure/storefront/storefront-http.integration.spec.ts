import { randomBytes } from "node:crypto";
import pg from "pg";
import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import {
  canonicalRequest,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  hashSecret,
  signRequest,
} from "./credential-crypto";
import { createServer } from "../../main";

const connectionString = process.env.BOMI_STOREFRONT_TEST_URL;
const appConnectionString = process.env.BOMI_STOREFRONT_TEST_APP_URL ?? connectionString;
const keyConfigured = Boolean(process.env.STOREFRONT_CREDENTIAL_KEY?.trim());
const describeHttp = connectionString && keyConfigured ? describe : describe.skip;

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const OPERATOR = "11111111-1111-4111-8111-111111111111";

describeHttp("storefront service authentication over HTTP", () => {
  let app: INestApplication;
  let database: pg.Client;
  let keyPrefix: string;
  let signingSecret: string;
  let credentialId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL_APP = appConnectionString;
    process.env.DATABASE_URL = appConnectionString;
    app = await createServer();
    await app.init();

    database = new pg.Client({ connectionString });
    await database.connect();
    keyPrefix = generateCredentialKeyPrefix();
    signingSecret = randomBytes(32).toString("base64url");
    const encrypted = encryptSigningSecret(signingSecret);
    const inserted = await database.query<{ id: string }>(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id, storefront_id, name, key_prefix, secret_hash, signing_ciphertext,
          signing_iv, signing_tag, key_version, created_by)
       VALUES ($1,$2,'http-test',$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [
        TENANT,
        STOREFRONT,
        keyPrefix,
        hashSecret(signingSecret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        encrypted.keyVersion,
        OPERATOR,
      ],
    );
    credentialId = inserted.rows[0].id;
  });

  afterAll(async () => {
    await database?.end().catch(() => {});
    await app?.close().catch(() => {});
  });

  function signedHeaders(path: string, options: { timestamp?: string; nonce?: string } = {}) {
    const timestamp = options.timestamp ?? String(Math.floor(Date.now() / 1000));
    const nonce = options.nonce ?? randomBytes(16).toString("hex");
    const canonical = canonicalRequest({
      method: "GET",
      path,
      timestamp,
      nonce,
      body: null,
    });
    return {
      "x-storefront-key": keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(signingSecret, canonical),
    };
  }

  it("accepts a valid signature and rejects a replayed nonce", async () => {
    const path = "/api/v1/storefront/catalogue";
    const headers = signedHeaders(path);
    const first = await request(app.getHttpServer()).get(path).set(headers);
    expect(first.status).toBe(200);
    expect(first.body.storefront.id).toBe(STOREFRONT);

    const replay = await request(app.getHttpServer()).get(path).set(headers);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe("storefront_unauthorized");

    const events = await database.query<{ outcome: string; reason: string }>(
      `SELECT outcome, reason FROM commerce_storefront_auth_events
        WHERE credential_id=$1::uuid ORDER BY occurred_at DESC`,
      [credentialId],
    );
    expect(events.rows.some((event) => event.outcome === "allowed")).toBe(true);
    expect(
      events.rows.some((event) => event.outcome === "denied" && event.reason === "nonce_replay"),
    ).toBe(true);
  });

  it("rejects a changed signature and stale timestamp", async () => {
    const path = "/api/v1/storefront/catalogue";
    const changed = signedHeaders(path);
    changed["x-storefront-signature"] = "0".repeat(64);
    const invalid = await request(app.getHttpServer()).get(path).set(changed);
    expect(invalid.status).toBe(401);

    const stale = signedHeaders(path, {
      timestamp: String(Math.floor(Date.now() / 1000) - 1000),
    });
    const expired = await request(app.getHttpServer()).get(path).set(stale);
    expect(expired.status).toBe(401);
  });

  it("keeps a nonce consumed when later work returns an error", async () => {
    const path = "/api/v1/storefront/orders/ORD-NOTFOUND";
    const headers = {
      ...signedHeaders(path),
      "x-guest-token": "not-the-right-token-value",
    };
    const first = await request(app.getHttpServer()).get(path).set(headers);
    expect(first.status).toBe(404);
    expect(first.body.code).toBe("order_not_found");

    const replay = await request(app.getHttpServer()).get(path).set(headers);
    expect(replay.status).toBe(401);
    expect(replay.body.code).toBe("storefront_unauthorized");

    const events = await database.query<{ outcome: string; reason: string }>(
      `SELECT outcome, reason FROM commerce_storefront_auth_events
        WHERE credential_id=$1::uuid ORDER BY occurred_at DESC`,
      [credentialId],
    );
    expect(events.rows.some((event) => event.outcome === "allowed")).toBe(true);
    expect(
      events.rows.some((event) => event.outcome === "denied" && event.reason === "nonce_replay"),
    ).toBe(true);
  });
});
