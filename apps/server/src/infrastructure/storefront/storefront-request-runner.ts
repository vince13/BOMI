import { Injectable } from "@nestjs/common";
import { ApiException, DatabaseNotConfiguredError } from "../../api/api-exception";
import type { SessionQueryClient } from "../database/authorised-session";
import { DatabasePool } from "../database/database-pool";
import { structuredLog } from "../observability/structured-log";
import { resolveClientIp } from "./client-ip";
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
    const ip = resolveClientIp(request);
    const userAgent = headerValue(request.headers["user-agent"]) ?? null;
    const requestPath =
      (request.originalUrl ?? request.url ?? "/").split("?")[0].slice(0, 512) || "/";

    const deny = (reason: string): never => {
      structuredLog("error", "storefront_auth_denied", {
        reason,
        ip,
        path: requestPath,
      });
      throw new ApiException(
        401,
        "storefront_unauthorized",
        "Storefront authentication is required.",
      );
    };

    if (!keyPrefix || !timestamp || !nonce || !signature) {
      return deny("missing_headers");
    }
    if (!/^sf_[a-f0-9]{16}$/.test(keyPrefix) || !/^[A-Za-z0-9_-]{16,128}$/.test(nonce)) {
      return deny("invalid_header_format");
    }
    if (!isFreshTimestamp(timestamp)) {
      return deny("stale_timestamp");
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
        await recordAuthEvent(client, null, "rate_limited", "auth_rate_limit", ip, requestPath);
        structuredLog("error", "storefront_auth_rate_limited", {
          reason: "auth_rate_limit",
          ip,
          path: requestPath,
        });
        throw new ApiException(429, "rate_limited", "Too many requests. Try again later.");
      }

      const credential = await lookupCredential(client, keyPrefix);
      if (!credential || credential.status !== "active") {
        await recordAuthEvent(
          client,
          credential?.id ?? null,
          "denied",
          credential ? "credential_revoked" : "unknown_credential",
          ip,
          requestPath,
        );
        return deny(credential ? "credential_revoked" : "unknown_credential");
      }
      if (credential.expires_at && new Date(credential.expires_at).getTime() <= Date.now()) {
        await recordAuthEvent(
          client,
          credential.id,
          "denied",
          "credential_expired",
          ip,
          requestPath,
        );
        return deny("credential_expired");
      }

      let secret: string;
      try {
        secret = decryptSigningSecret({
          ciphertext: credential.signing_ciphertext,
          iv: credential.signing_iv,
          tag: credential.signing_tag,
          keyVersion: credential.key_version,
        });
      } catch (error) {
        await recordAuthEvent(
          client,
          credential.id,
          "denied",
          "credential_key_unavailable",
          ip,
          requestPath,
        );
        throw error;
      }
      if (!constantTimeEqualHex(hashSecret(secret), credential.secret_hash)) {
        await recordAuthEvent(
          client,
          credential.id,
          "denied",
          "credential_integrity_failed",
          ip,
          requestPath,
        );
        return deny("credential_integrity_failed");
      }
      const canonical = canonicalRequest({
        method: request.method ?? "GET",
        path: request.originalUrl ?? request.url ?? "/",
        timestamp,
        nonce,
        body: request.body,
      });
      if (!verifySignature(secret, canonical, signature)) {
        await recordAuthEvent(
          client,
          credential.id,
          "denied",
          "signature_invalid",
          ip,
          requestPath,
        );
        return deny("signature_invalid");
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
        await recordAuthEvent(
          client,
          credential.id,
          "rate_limited",
          "credential_rate_limit",
          ip,
          requestPath,
        );
        structuredLog("error", "storefront_auth_rate_limited", {
          reason: "credential_rate_limit",
          ip,
          path: requestPath,
          credential_id: credential.id,
        });
        throw new ApiException(429, "rate_limited", "Too many requests. Try again later.");
      }

      const nonceAccepted = await commitNonce(client, credential.id, nonce);
      if (!nonceAccepted) {
        await recordAuthEvent(client, credential.id, "denied", "nonce_replay", ip, requestPath);
        return deny("nonce_replay");
      }

      await client.query("BEGIN");
      await client.query("SET LOCAL ROLE bomi_app");
      await client.query("SELECT bomi.storefront_credential_mark_used($1::uuid)", [credential.id]);
      await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [credential.tenant_id]);
      await client.query("SELECT set_config('bomi.storefront_id', $1, true)", [
        credential.storefront_id,
      ]);
      await client.query("SELECT set_config('bomi.storefront_auth', 'on', true)");

      const hierarchy = await client.query<{ active: boolean }>(
        "SELECT bomi.storefront_hierarchy_active($1::uuid) AS active",
        [credential.storefront_id],
      );
      if (!hierarchy.rows[0]?.active) {
        throw new ApiException(
          404,
          "storefront_unavailable",
          "This storefront is currently unavailable.",
        );
      }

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
      await recordAuthEvent(client, credential.id, "allowed", "ok", ip, requestPath);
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

async function recordAuthEvent(
  client: SessionQueryClient,
  credentialId: string | null,
  outcome: "allowed" | "denied" | "rate_limited",
  reason: string,
  ip: string,
  path: string,
): Promise<void> {
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT bomi.storefront_record_auth_event($1::uuid, $2, $3, $4, $5)", [
      credentialId,
      outcome,
      reason,
      ip,
      path,
    ]);
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The connection may already be aborted.
    }
    structuredLog("error", "storefront_auth_event_record_failed", {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
