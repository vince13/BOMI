import { Injectable } from "@nestjs/common";
import { ApiException, DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "../database/authorised-session";
import { DatabasePool } from "../database/database-pool";
import {
  canonicalRequest,
  constantTimeEqualHex,
  decryptSigningSecret,
  hashSecret,
  isFreshTimestamp,
  StorefrontCredentialKeyNotConfiguredError,
  StorefrontCredentialKeyVersionError,
  verifySignature,
} from "./credential-crypto";

export interface StorefrontRequestLike {
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  method?: string;
  originalUrl?: string;
  url?: string;
  body?: unknown;
  ip?: string;
  socket?: { remoteAddress?: string };
}

export interface StorefrontWorkContext {
  tenantId: string;
  storefrontId: string;
  credentialId: string;
  client: SessionQueryClient;
  ip: string;
  userAgent: string | null;
  request: StorefrontRequestLike;
}

interface CredentialLookupRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  storefront_id: string;
  status: string;
  expires_at: string | null;
  secret_hash: string;
  signing_ciphertext: string;
  signing_iv: string;
  signing_tag: string;
  key_version: number;
}

const AUTH_WINDOW_SECONDS = 60;
const AUTH_IP_LIMIT = 60;
const AUTH_KEY_LIMIT = 60;
const CREDENTIAL_LIMIT = 600;
const IP_WORK_LIMIT = 300;

@Injectable()
export class StorefrontRequestRunner {
  constructor(private readonly database: DatabasePool) {}

  async withStorefrontSession<T>(
    request: StorefrontRequestLike,
    work: (context: StorefrontWorkContext) => Promise<T>,
  ): Promise<T> {
    const keyPrefix = headerValue(request.headers["x-storefront-key"])?.trim() ?? "";
    const timestamp = headerValue(request.headers["x-storefront-timestamp"])?.trim() ?? "";
    const nonce = headerValue(request.headers["x-storefront-nonce"])?.trim() ?? "";
    const signature = headerValue(request.headers["x-storefront-signature"])?.trim() ?? "";
    const ip = clientIp(request);
    const userAgent = headerValue(request.headers["user-agent"]) ?? null;

    if (!keyPrefix || !timestamp || !nonce || !signature) {
      throw new ApiException(
        401,
        "storefront_unauthorized",
        "Storefront authentication is required.",
      );
    }
    if (!/^sf_[a-f0-9]{16}$/.test(keyPrefix) || !/^[A-Za-z0-9_-]{16,128}$/.test(nonce)) {
      throw new ApiException(
        401,
        "storefront_unauthorized",
        "Storefront authentication is required.",
      );
    }
    if (!isFreshTimestamp(timestamp)) {
      throw new ApiException(
        401,
        "storefront_unauthorized",
        "Storefront authentication is required.",
      );
    }

    let connection: Awaited<ReturnType<DatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      const client = connection.client;
      await assertRequestRole(client);

      const ipAllowed = await commitRateLimit(
        client,
        `storefront:auth:ip:${ip}`,
        AUTH_IP_LIMIT,
        AUTH_WINDOW_SECONDS,
      );
      const keyAllowed = await commitRateLimit(
        client,
        `storefront:auth:keyip:${keyPrefix}:${ip}`,
        AUTH_KEY_LIMIT,
        AUTH_WINDOW_SECONDS,
      );
      if (!ipAllowed || !keyAllowed) {
        throw new ApiException(429, "rate_limited", "Too many requests. Try again later.");
      }

      const credential = await lookupCredential(client, keyPrefix);
      if (!credential || credential.status !== "active") {
        throw new ApiException(
          401,
          "storefront_unauthorized",
          "Storefront authentication is required.",
        );
      }
      if (credential.expires_at && new Date(credential.expires_at).getTime() <= Date.now()) {
        throw new ApiException(
          401,
          "storefront_unauthorized",
          "Storefront authentication is required.",
        );
      }

      const secret = decryptSigningSecret({
        ciphertext: credential.signing_ciphertext,
        iv: credential.signing_iv,
        tag: credential.signing_tag,
        keyVersion: credential.key_version,
      });
      if (!constantTimeEqualHex(hashSecret(secret), credential.secret_hash)) {
        throw new ApiException(
          401,
          "storefront_unauthorized",
          "Storefront authentication is required.",
        );
      }
      const canonical = canonicalRequest({
        method: request.method ?? "GET",
        path: request.originalUrl ?? request.url ?? "/",
        timestamp,
        nonce,
        body: request.body,
      });
      if (!verifySignature(secret, canonical, signature)) {
        throw new ApiException(
          401,
          "storefront_unauthorized",
          "Storefront authentication is required.",
        );
      }

      const credentialAllowed = await commitRateLimit(
        client,
        `storefront:credential:${credential.id}`,
        CREDENTIAL_LIMIT,
        AUTH_WINDOW_SECONDS,
      );
      const workAllowed = await commitRateLimit(
        client,
        `storefront:ip:${ip}`,
        IP_WORK_LIMIT,
        AUTH_WINDOW_SECONDS,
      );
      if (!credentialAllowed || !workAllowed) {
        throw new ApiException(429, "rate_limited", "Too many requests. Try again later.");
      }

      const nonceAccepted = await commitNonce(client, credential.id, nonce);
      if (!nonceAccepted) {
        throw new ApiException(
          401,
          "storefront_unauthorized",
          "Storefront authentication is required.",
        );
      }

      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_app");
      await client.query("SELECT bomi.storefront_credential_mark_used($1::uuid)", [credential.id]);
      await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [credential.tenant_id]);
      await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [
        credential.storefront_id,
      ]);
      await client.query("SELECT set_config('bomi.storefront_auth', 'on', true)");

      const result = await work({
        tenantId: credential.tenant_id,
        storefrontId: credential.storefront_id,
        credentialId: credential.id,
        client,
        ip,
        userAgent,
        request,
      });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      destroy = true;
      if (connection) {
        try {
          await connection.client.query("ROLLBACK");
        } catch {
          // The transaction may already be closed or aborted.
        }
      }
      if (error instanceof ApiException) {
        throw error;
      }
      if (error instanceof StorefrontCredentialKeyNotConfiguredError) {
        throw new ApiException(
          503,
          "storefront_auth_not_configured",
          "Storefront authentication is not configured.",
        );
      }
      if (error instanceof StorefrontCredentialKeyVersionError) {
        throw new ApiException(
          503,
          "storefront_auth_not_configured",
          "Storefront authentication is not configured.",
        );
      }
      if (error instanceof DatabaseNotConfiguredError) {
        throw new ApiException(503, "database_not_configured", "Database is not configured.");
      }
      throw error;
    } finally {
      connection?.release(destroy);
    }
  }
}

async function assertRequestRole(client: SessionQueryClient): Promise<void> {
  const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
    "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user",
  );
  const sessionRole = role.rows[0];
  if (!sessionRole || sessionRole.rolsuper !== false || sessionRole.rolbypassrls !== false) {
    throw new ApiException(
      503,
      "request_role_not_permitted",
      "The database request role is not permitted.",
    );
  }
}

async function commitRateLimit(
  client: SessionQueryClient,
  bucket: string,
  maxHits: number,
  windowSeconds: number,
): Promise<boolean> {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const result = await client.query<{ allowed: boolean }>(
    "SELECT bomi.storefront_rate_limit_hit($1, $2, $3) AS allowed",
    [bucket, maxHits, windowSeconds],
  );
  await client.query("COMMIT");
  return result.rows[0]?.allowed === true;
}

async function commitNonce(
  client: SessionQueryClient,
  credentialId: string,
  nonce: string,
): Promise<boolean> {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const result = await client.query<{ accepted: boolean }>(
    "SELECT bomi.storefront_nonce_accept($1::uuid, $2, $3::timestamptz) AS accepted",
    [credentialId, nonce, new Date(Date.now() + 15 * 60 * 1000).toISOString()],
  );
  await client.query("COMMIT");
  return result.rows[0]?.accepted === true;
}

async function lookupCredential(
  client: SessionQueryClient,
  keyPrefix: string,
): Promise<CredentialLookupRow | null> {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const result = await client.query<CredentialLookupRow>(
    `SELECT id, tenant_id, storefront_id, status, expires_at, secret_hash,
            signing_ciphertext, signing_iv, signing_tag, key_version
       FROM bomi.storefront_credential_lookup($1)`,
    [keyPrefix],
  );
  await client.query("COMMIT");
  return result.rows[0] ?? null;
}

export function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function clientIp(request: StorefrontRequestLike): string {
  const forwarded = headerValue(request.headers["x-forwarded-for"]);
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) {
      return first;
    }
  }
  return request.ip ?? request.socket?.remoteAddress ?? "unknown";
}
