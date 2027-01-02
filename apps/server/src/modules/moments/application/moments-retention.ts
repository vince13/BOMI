import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { deleteMomentsObject, momentsBucketConfiguration } from "./moments-storage";
import { recordMomentsOperationalEvent } from "./moments-observability";

export interface MomentsRetentionConfig {
  batchSize: number;
  removedGraceHours: number;
  sessionGraceHours: number;
  credentialRetentionDays: number;
  intervalSeconds: number;
}

export interface MomentsRetentionSummary {
  scannedMedia: number;
  purgedMedia: number;
  skippedMedia: number;
  failedMedia: number;
  scannedSessions: number;
  purgedSessions: number;
  skippedSessions: number;
  failedSessions: number;
  uploadGrantsDeleted: number;
  shareGrantsDeleted: number;
  rateLimitCountersDeleted: number;
  credentialPurgeFailed: boolean;
}

export interface MomentsRetentionDependencies {
  deleteObject?: (input: { bucket: string; objectKey: string; tenantId: string }) => Promise<void>;
}

function envInt(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

export function momentsRetentionConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): MomentsRetentionConfig {
  return {
    batchSize: envInt(env, "MOMENTS_RETENTION_PURGE_BATCH_SIZE", 50, 1, 500),
    removedGraceHours: envInt(env, "MOMENTS_REMOVED_MEDIA_GRACE_HOURS", 24, 0, 720),
    sessionGraceHours: envInt(env, "MOMENTS_SESSION_PURGE_GRACE_HOURS", 24, 1, 720),
    credentialRetentionDays: envInt(env, "MOMENTS_EXPIRED_CREDENTIAL_RETENTION_DAYS", 30, 1, 3650),
    intervalSeconds: envInt(env, "MOMENTS_RETENTION_INTERVAL_SECONDS", 900, 30, 86_400),
  };
}

function safeErrorCode(error: unknown): string {
  if (error instanceof ApiException) return error.code;
  if (typeof error === "object" && error !== null) {
    const code = (error as Record<string, unknown>).code;
    if (typeof code === "string" && /^[A-Za-z0-9._-]{1,60}$/.test(code)) return code;
  }
  return "operation_failed";
}

async function rollbackQuietly(client: SessionQueryClient): Promise<void> {
  try {
    await client.query("ROLLBACK");
  } catch {
    // The transaction may already be closed.
  }
}

async function purgeMediaBatch(
  client: SessionQueryClient,
  config: MomentsRetentionConfig,
  deleteObject: NonNullable<MomentsRetentionDependencies["deleteObject"]>,
  summary: MomentsRetentionSummary,
): Promise<void> {
  await client.query("BEGIN");
  let candidates;
  try {
    await client.query("SET LOCAL ROLE bomi_media_maintenance");
    candidates = await client.query<{ media_id: string }>(
      "SELECT media_id FROM bomi.moments_purge_media_candidate_ids($1::integer, $2::integer)",
      [config.batchSize, config.removedGraceHours],
    );
    await client.query("COMMIT");
  } catch (error) {
    await rollbackQuietly(client);
    throw error;
  }
  summary.scannedMedia = candidates.rows.length;
  for (const candidate of candidates.rows) {
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL ROLE bomi_media_maintenance");
      const locked = await client.query<{
        media_id: string;
        tenant_id: string;
        reason: string;
        objects: unknown;
      }>(
        "SELECT * FROM bomi.moments_lock_media_for_purge($1::uuid, $2::integer)",
        [candidate.media_id, config.removedGraceHours],
      );
      const row = locked.rows[0];
      if (!row) {
        await client.query("COMMIT");
        summary.skippedMedia += 1;
        continue;
      }
      const objects = Array.isArray(row.objects)
        ? (row.objects as Array<{ bucket?: unknown; object_key?: unknown }>)
        : [];
      for (const object of objects) {
        if (typeof object.bucket !== "string" || typeof object.object_key !== "string") {
          throw new ApiException(503, "moments_storage_unavailable", "Private media object metadata is invalid.");
        }
        await deleteObject({
          bucket: object.bucket,
          objectKey: object.object_key,
          tenantId: row.tenant_id,
        });
      }
      const finalized = await client.query<{ ok: boolean }>(
        "SELECT bomi.moments_finalize_media_purge($1::uuid, $2) AS ok",
        [candidate.media_id, row.reason],
      );
      if (finalized.rows[0]?.ok !== true) {
        await rollbackQuietly(client);
        summary.skippedMedia += 1;
        continue;
      }
      await client.query("COMMIT");
      summary.purgedMedia += 1;
    } catch (error) {
      await rollbackQuietly(client);
      summary.failedMedia += 1;
      recordMomentsOperationalEvent("error", "moments.retention_purge_failed", {
        scope: "media",
        reason: safeErrorCode(error),
      });
    }
  }
}

async function purgeSessionBatch(
  client: SessionQueryClient,
  config: MomentsRetentionConfig,
  deleteObject: NonNullable<MomentsRetentionDependencies["deleteObject"]>,
  summary: MomentsRetentionSummary,
): Promise<void> {
  await client.query("BEGIN");
  let candidates;
  try {
    await client.query("SET LOCAL ROLE bomi_media_maintenance");
    candidates = await client.query<{ session_id: string }>(
      "SELECT session_id FROM bomi.moments_purge_session_candidate_ids($1::integer, $2::integer)",
      [config.batchSize, config.sessionGraceHours],
    );
    await client.query("COMMIT");
  } catch (error) {
    await rollbackQuietly(client);
    throw error;
  }
  summary.scannedSessions = candidates.rows.length;
  for (const candidate of candidates.rows) {
    await client.query("BEGIN");
    try {
      await client.query("SET LOCAL ROLE bomi_media_maintenance");
      const locked = await client.query<{
        session_id: string;
        tenant_id: string;
        bucket: string;
        object_key: string;
        reason: string;
      }>(
        "SELECT * FROM bomi.moments_lock_session_for_purge($1::uuid, $2::integer)",
        [candidate.session_id, config.sessionGraceHours],
      );
      const row = locked.rows[0];
      if (!row) {
        await client.query("COMMIT");
        summary.skippedSessions += 1;
        continue;
      }
      await deleteObject({
        bucket: row.bucket,
        objectKey: row.object_key,
        tenantId: row.tenant_id,
      });
      const finalized = await client.query<{ ok: boolean }>(
        "SELECT bomi.moments_finalize_session_purge($1::uuid, $2) AS ok",
        [candidate.session_id, row.reason],
      );
      if (finalized.rows[0]?.ok !== true) {
        await rollbackQuietly(client);
        summary.skippedSessions += 1;
        continue;
      }
      await client.query("COMMIT");
      summary.purgedSessions += 1;
    } catch (error) {
      await rollbackQuietly(client);
      summary.failedSessions += 1;
      recordMomentsOperationalEvent("error", "moments.retention_purge_failed", {
        scope: "session",
        reason: safeErrorCode(error),
      });
    }
  }
}

async function purgeCredentials(
  client: SessionQueryClient,
  config: MomentsRetentionConfig,
  summary: MomentsRetentionSummary,
): Promise<void> {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_media_maintenance");
    const result = await client.query<{
      upload_grants_deleted: number;
      share_grants_deleted: number;
      rate_limit_counters_deleted: number;
    }>(
      "SELECT * FROM bomi.moments_purge_expired_credentials($1::integer)",
      [config.credentialRetentionDays],
    );
    await client.query("COMMIT");
    const row = result.rows[0];
    summary.uploadGrantsDeleted = Number(row?.upload_grants_deleted ?? 0);
    summary.shareGrantsDeleted = Number(row?.share_grants_deleted ?? 0);
    summary.rateLimitCountersDeleted = Number(row?.rate_limit_counters_deleted ?? 0);
  } catch (error) {
    await rollbackQuietly(client);
    summary.credentialPurgeFailed = true;
    recordMomentsOperationalEvent("error", "moments.retention_purge_failed", {
      scope: "credentials",
      reason: safeErrorCode(error),
    });
  }
}

export async function runMomentsRetentionOnce(
  client: SessionQueryClient,
  config: MomentsRetentionConfig = momentsRetentionConfigFromEnv(),
  dependencies: MomentsRetentionDependencies = {},
): Promise<MomentsRetentionSummary> {
  const deleteObject = dependencies.deleteObject ?? deleteMomentsObject;
  if (!dependencies.deleteObject && !momentsBucketConfiguration().configured) {
    throw new ApiException(
      503,
      "moments_storage_not_configured",
      "Private moments media storage is not configured for retention purge.",
    );
  }
  const summary: MomentsRetentionSummary = {
    scannedMedia: 0,
    purgedMedia: 0,
    skippedMedia: 0,
    failedMedia: 0,
    scannedSessions: 0,
    purgedSessions: 0,
    skippedSessions: 0,
    failedSessions: 0,
    uploadGrantsDeleted: 0,
    shareGrantsDeleted: 0,
    rateLimitCountersDeleted: 0,
    credentialPurgeFailed: false,
  };
  await purgeMediaBatch(client, config, deleteObject, summary);
  await purgeSessionBatch(client, config, deleteObject, summary);
  await purgeCredentials(client, config, summary);
  recordMomentsOperationalEvent("info", "moments.retention_run_complete", {
    scannedMedia: summary.scannedMedia,
    purgedMedia: summary.purgedMedia,
    skippedMedia: summary.skippedMedia,
    failedMedia: summary.failedMedia,
    scannedSessions: summary.scannedSessions,
    purgedSessions: summary.purgedSessions,
    skippedSessions: summary.skippedSessions,
    failedSessions: summary.failedSessions,
    uploadGrantsDeleted: summary.uploadGrantsDeleted,
    shareGrantsDeleted: summary.shareGrantsDeleted,
    rateLimitCountersDeleted: summary.rateLimitCountersDeleted,
    credentialPurgeFailed: summary.credentialPurgeFailed,
  });
  return summary;
}
