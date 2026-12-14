import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  currentCredentialKeyVersion,
  decryptSigningSecret,
  encryptSigningSecret,
  StorefrontCredentialKeyNotConfiguredError,
  StorefrontCredentialKeyVersionError,
} from "../../../infrastructure/storefront/credential-crypto";
import { numberOrZero, recordAudit, requireCommercePermission } from "./commerce-common";

export interface SecurityCleanupOptions {
  nonceRetentionHours: number;
  rateLimitRetentionHours: number;
  authEventRetentionDays: number;
}

export interface SecurityCleanupResult {
  deletedNonces: number;
  deletedRateLimits: number;
  deletedAuthEvents: number;
}

function credentialKeyError(error: unknown): never {
  if (
    error instanceof StorefrontCredentialKeyNotConfiguredError ||
    error instanceof StorefrontCredentialKeyVersionError
  ) {
    throw new ApiException(
      503,
      "storefront_auth_not_configured",
      "Storefront credential encryption is not configured for this key version.",
    );
  }
  throw error;
}

export async function rotateCredentialEncryption(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<{ storefrontId: string; currentKeyVersion: number; rotated: number }> {
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.storefront.write",
    storefront.rows[0].business_id,
  );
  let currentKeyVersion: number;
  try {
    currentKeyVersion = currentCredentialKeyVersion();
  } catch (error) {
    credentialKeyError(error);
  }
  const credentials = await client.query<{
    id: string;
    signing_ciphertext: string;
    signing_iv: string;
    signing_tag: string;
    key_version: number;
  }>(
    `SELECT id, signing_ciphertext, signing_iv, signing_tag, key_version
       FROM commerce_storefront_credentials
      WHERE storefront_id = $1::uuid
        AND status = 'active'
        AND key_version <> $2
      ORDER BY id`,
    [storefrontId, currentKeyVersion],
  );
  let rotated = 0;
  for (const credential of credentials.rows) {
    let secret: string;
    try {
      secret = decryptSigningSecret({
        ciphertext: credential.signing_ciphertext,
        iv: credential.signing_iv,
        tag: credential.signing_tag,
        keyVersion: credential.key_version,
      });
    } catch (error) {
      credentialKeyError(error);
    }
    let encrypted: ReturnType<typeof encryptSigningSecret>;
    try {
      encrypted = encryptSigningSecret(secret, currentKeyVersion);
    } catch (error) {
      credentialKeyError(error);
    }
    await client.query("SELECT bomi.storefront_reencrypt_credential($1::uuid, $2, $3, $4, $5)", [
      credential.id,
      encrypted.ciphertext,
      encrypted.iv,
      encrypted.tag,
      encrypted.keyVersion,
    ]);
    await recordAudit(client, {
      action: "commerce.storefront_credential_reencrypted",
      objectType: "commerce_storefront_credential",
      objectId: credential.id,
      payload: {
        storefrontId,
        fromKeyVersion: credential.key_version,
        toKeyVersion: encrypted.keyVersion,
      },
    });
    rotated += 1;
  }
  return { storefrontId, currentKeyVersion, rotated };
}

export async function authenticationPosture(client: SessionQueryClient, windowMinutes: number) {
  await requireCommercePermission(client, "commerce.storefront.write", null);
  const events = await client.query<{
    outcome: string;
    reason: string;
    event_count: number;
    last_seen: string | null;
  }>(
    `SELECT outcome, reason, event_count, last_seen
       FROM bomi.storefront_auth_monitoring($1)`,
    [windowMinutes],
  );
  const credentials = await client.query<{
    status: string;
    count: number;
    expiring_7d: number;
  }>(
    `SELECT status,
            count(*)::int AS count,
            count(*) FILTER (
              WHERE status = 'active'
                AND expires_at IS NOT NULL
                AND expires_at <= now() + interval '7 days'
            )::int AS expiring_7d
       FROM commerce_storefront_credentials
      GROUP BY status
      ORDER BY status`,
  );
  const credentialCounts = new Map(
    credentials.rows.map((row) => [row.status, numberOrZero(row.count)] as const),
  );
  return {
    windowMinutes,
    credentials: {
      active: credentialCounts.get("active") ?? 0,
      revoked: credentialCounts.get("revoked") ?? 0,
      expiringWithin7Days: credentials.rows.reduce(
        (total, row) => total + numberOrZero(row.expiring_7d),
        0,
      ),
    },
    authEvents: events.rows.map((row) => ({
      outcome: row.outcome,
      reason: row.reason,
      count: numberOrZero(row.event_count),
      lastSeen: row.last_seen,
    })),
  };
}

export async function cleanupStorefrontSecurityState(
  client: SessionQueryClient,
  options: SecurityCleanupOptions,
): Promise<SecurityCleanupResult> {
  const result = await client.query<{
    deleted_nonces: string | number;
    deleted_rate_limits: string | number;
    deleted_auth_events: string | number;
  }>(
    `SELECT deleted_nonces, deleted_rate_limits, deleted_auth_events
       FROM bomi.storefront_security_cleanup($1, $2, $3)`,
    [options.nonceRetentionHours, options.rateLimitRetentionHours, options.authEventRetentionDays],
  );
  const row = result.rows[0];
  return {
    deletedNonces: numberOrZero(row?.deleted_nonces),
    deletedRateLimits: numberOrZero(row?.deleted_rate_limits),
    deletedAuthEvents: numberOrZero(row?.deleted_auth_events),
  };
}

export function securityCleanupOptionsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SecurityCleanupOptions {
  const read = (name: string, fallback: number, min: number, max: number): number => {
    const value = Number.parseInt(env[name] ?? "", 10);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  };
  return {
    nonceRetentionHours: read("STOREFRONT_NONCE_RETENTION_HOURS", 24, 1, 720),
    rateLimitRetentionHours: read("STOREFRONT_RATE_LIMIT_RETENTION_HOURS", 48, 1, 720),
    authEventRetentionDays: read("STOREFRONT_AUTH_EVENT_RETENTION_DAYS", 30, 1, 365),
  };
}
