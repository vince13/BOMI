import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  createR2MediaStorageFromEnv,
  isManagedPublicPath,
  isPublicCommerceObjectKey,
  isQuarantineObjectKey,
  plannedPublicPathForQuarantineKey,
  publicObjectKey,
  type CommerceMediaStorage,
  type CommerceMediaStorageConfiguration,
  readCommerceMediaStorageConfiguration,
} from "../../../infrastructure/storage/r2-media-storage";
import { structuredLog } from "../../../infrastructure/observability/structured-log";
import type { CommerceMediaCreateInput } from "@bomi/validation";
import { normalizeMediaContentType, validateExternalMediaUrl } from "./media-url";
import {
  commerceDatabaseError,
  currentActorId,
  currentTenantId,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";

const MEDIA_COLUMNS = `id, business_id, bucket, object_key, public_path, content_type, byte_size,
  alt_text, rights_note, visibility, status, created_at, updated_at`;

export interface MediaRow {
  [key: string]: unknown;
  id: string;
  business_id: string;
  bucket: string;
  object_key: string;
  public_path: string;
  content_type: string;
  byte_size: number | string | null;
  alt_text: string | null;
  rights_note: string | null;
  visibility: string;
  status: string;
  created_at: unknown;
  updated_at?: unknown;
}

const DEFAULT_QUARANTINE_TTL_HOURS = 24;
const MAX_CLEANUP_ROWS = 100;

export function quarantineRetentionHours(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.COMMERCE_MEDIA_QUARANTINE_TTL_HOURS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return DEFAULT_QUARANTINE_TTL_HOURS;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 720) {
    return DEFAULT_QUARANTINE_TTL_HOURS;
  }
  return parsed;
}

function assertStorage(storageOverride?: CommerceMediaStorage): CommerceMediaStorage {
  const storage = storageOverride ?? createR2MediaStorageFromEnv(process.env);
  if ("ok" in storage) {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Product-media quarantine and public publication storage are not configured.",
    );
  }
  return storage;
}

type ConfiguredMediaStorage = Extract<CommerceMediaStorageConfiguration, { ok: true }>;

function assertMediaStorageConfigured(): ConfiguredMediaStorage {
  const configuration = readCommerceMediaStorageConfiguration(process.env);
  if (!configuration.ok) {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Product-media quarantine and public publication storage are not configured.",
    );
  }
  return configuration;
}

async function loadMediaForMutation(
  client: SessionQueryClient,
  mediaId: string,
): Promise<MediaRow> {
  const result = await client.query<MediaRow>(
    `SELECT ${MEDIA_COLUMNS}
       FROM commerce_media
      WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()
      LIMIT 1`,
    [mediaId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ApiException(404, "media_not_found", "Media was not found.");
  }
  return row;
}

async function lockMedia(client: SessionQueryClient, mediaId: string): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `commerce-media:${mediaId}`,
  ]);
}

function validateManagedCreateInput(
  tenantId: string,
  input: CommerceMediaCreateInput,
  configuration: ConfiguredMediaStorage,
): void {
  if (input.bucket !== configuration.quarantineBucket) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Uploaded media must use the configured private quarantine location.",
    );
  }
  if (input.objectKey.startsWith("evidence/") || input.objectKey.includes("/evidence/")) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Private evidence prefixes cannot be used for customer product media.",
    );
  }
  const plannedPublicPath = plannedPublicPathForQuarantineKey(tenantId, input.objectKey);
  if (
    !plannedPublicPath ||
    !isQuarantineObjectKey(tenantId, input.objectKey) ||
    input.publicPath !== plannedPublicPath
  ) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Uploaded media must stay inside the tenant quarantine and commerce media paths.",
    );
  }
  if (input.visibility !== "public" && input.visibility !== "private") {
    throw new ApiException(400, "validation_failed", "Media visibility is not valid.");
  }
}

export async function createMedia(client: SessionQueryClient, input: CommerceMediaCreateInput) {
  await requireCommercePermission(client, "commerce.media.write", input.businessId);
  if (Object.prototype.hasOwnProperty.call(input as Record<string, unknown>, "status")) {
    throw new ApiException(
      400,
      "validation_failed",
      "Media approval status is controlled by the server. Create media and use the approval workflow.",
    );
  }
  if (!normalizeMediaContentType(input.contentType)) {
    throw new ApiException(400, "validation_failed", "Media content type is not supported.");
  }
  const evidenceBucket = process.env.R2_BUCKET?.trim();
  if (input.objectKey.startsWith("evidence/") || input.objectKey.includes("/evidence/")) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Private evidence prefixes cannot be used for customer product media.",
    );
  }
  if (input.bucket === "external") {
    const externalUrl = validateExternalMediaUrl(input.publicPath);
    if (
      !externalUrl.ok ||
      input.visibility !== "public" ||
      !input.objectKey.startsWith("external/") ||
      input.objectKey.includes("..") ||
      input.objectKey.includes("\\") ||
      input.objectKey.includes("%")
    ) {
      throw new ApiException(
        400,
        "validation_failed",
        externalUrl.ok
          ? "External media requires a safe external object key and public visibility."
          : externalUrl.reason,
      );
    }
  } else {
    const tenantId = await currentTenantId(client);
    const configuredQuarantineBucket =
      process.env.COMMERCE_MEDIA_QUARANTINE_BUCKET?.trim() || evidenceBucket || "";
    if (!configuredQuarantineBucket || input.bucket !== configuredQuarantineBucket) {
      throw new ApiException(
        400,
        "media_bucket_not_allowed",
        "Uploaded media must use the configured private quarantine location.",
      );
    }
    const plannedPublicPath = plannedPublicPathForQuarantineKey(tenantId, input.objectKey);
    if (
      !plannedPublicPath ||
      !isQuarantineObjectKey(tenantId, input.objectKey) ||
      input.publicPath !== plannedPublicPath
    ) {
      throw new ApiException(
        400,
        "media_bucket_not_allowed",
        "Uploaded media must stay inside the tenant quarantine and commerce media paths.",
      );
    }
    if (input.visibility !== "public" && input.visibility !== "private") {
      throw new ApiException(400, "validation_failed", "Media visibility is not valid.");
    }
    validateManagedCreateInput(tenantId, input, assertMediaStorageConfigured());
  }
  const actor = await currentActorId(client);
  try {
    const result = await client.query<MediaRow>(
      `INSERT INTO commerce_media
         (tenant_id, business_id, bucket, object_key, public_path, content_type, byte_size,
          alt_text, rights_note, visibility, status, created_by)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10::uuid)
       RETURNING ${MEDIA_COLUMNS}`,
      [
        input.businessId,
        input.bucket,
        input.objectKey,
        input.publicPath,
        input.contentType,
        input.byteSize ?? null,
        input.altText ?? null,
        input.rightsNote ?? null,
        input.visibility,
        actor,
      ],
    );
    await recordAudit(client, {
      action: "commerce.media_created",
      objectType: "commerce_media",
      objectId: result.rows[0].id,
      payload: {
        businessId: input.businessId,
        visibility: input.visibility,
        status: "pending",
        approvalRequired: true,
        storage: input.bucket === "external" ? "external_url" : "quarantine",
      },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Media request is not valid.");
  }
}

export async function approveMedia(
  client: SessionQueryClient,
  mediaId: string,
  storageOverride?: CommerceMediaStorage,
) {
  await lockMedia(client, mediaId);
  let row = await loadMediaForMutation(client, mediaId);
  await requireCommercePermission(client, "commerce.media.write", row.business_id);
  if (row.status === "approved") {
    return row;
  }
  if (row.status !== "pending") {
    throw new ApiException(409, "media_not_pending", "Only pending media can be approved.");
  }
  if (row.bucket === "external") {
    const externalUrl = validateExternalMediaUrl(row.public_path);
    if (
      !externalUrl.ok ||
      row.visibility !== "public" ||
      !normalizeMediaContentType(row.content_type)
    ) {
      throw new ApiException(
        400,
        "media_external_url_invalid",
        "External media URL or content type is not allowed. Reject it and add a safe HTTPS reference.",
      );
    }
    const updated = await client.query<MediaRow>(
      `UPDATE commerce_media
          SET status = 'approved', updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'pending'
        RETURNING ${MEDIA_COLUMNS}`,
      [mediaId],
    );
    if (!updated.rows[0]) {
      throw new ApiException(409, "media_not_pending", "Media is no longer pending.");
    }
    await recordAudit(client, {
      action: "commerce.media_approved",
      objectType: "commerce_media",
      objectId: mediaId,
      payload: { businessId: row.business_id, publication: "external_url" },
    });
    return updated.rows[0];
  }

  const tenantId = await currentTenantId(client);
  const configuration = assertMediaStorageConfigured();

  if (row.visibility !== "public") {
    const updated = await client.query<MediaRow>(
      `UPDATE commerce_media
          SET status = 'approved', updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'pending'
        RETURNING ${MEDIA_COLUMNS}`,
      [mediaId],
    );
    if (!updated.rows[0]) {
      throw new ApiException(409, "media_not_pending", "Media is no longer pending.");
    }
    await recordAudit(client, {
      action: "commerce.media_approved",
      objectType: "commerce_media",
      objectId: mediaId,
      payload: { businessId: row.business_id, publication: "private_only" },
    });
    return updated.rows[0];
  }

  if (
    row.bucket === configuration.publicBucket &&
    isManagedPublicPath(row.public_path) &&
    row.object_key === publicObjectKey(tenantId, row.public_path)
  ) {
    // Legacy pending records created before quarantine existed may already be in the
    // public bucket. They are still never listed publicly until approved.
    const updated = await client.query<MediaRow>(
      `UPDATE commerce_media
          SET status = 'approved', updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'pending'
        RETURNING ${MEDIA_COLUMNS}`,
      [mediaId],
    );
    if (!updated.rows[0]) {
      throw new ApiException(409, "media_not_pending", "Media is no longer pending.");
    }
    await recordAudit(client, {
      action: "commerce.media_approved",
      objectType: "commerce_media",
      objectId: mediaId,
      payload: { businessId: row.business_id, publication: "already_public" },
    });
    return updated.rows[0];
  }

  if (!normalizeMediaContentType(row.content_type)) {
    throw new ApiException(
      409,
      "media_publication_invalid",
      "Media content type is not supported for publication.",
    );
  }
  const storage = assertStorage(storageOverride);
  if (
    row.bucket !== storage.quarantineBucket ||
    !isQuarantineObjectKey(tenantId, row.object_key) ||
    !isManagedPublicPath(row.public_path) ||
    plannedPublicPathForQuarantineKey(tenantId, row.object_key) !== row.public_path
  ) {
    throw new ApiException(
      409,
      "media_publication_invalid",
      "Media is not in the expected quarantine location for publication.",
    );
  }

  try {
    await storage.publishObject({
      authorisedTenantId: tenantId,
      sourceBucket: row.bucket,
      sourceKey: row.object_key,
      publicPath: row.public_path,
      expectedContentType: row.content_type,
      expectedByteSize: row.byte_size === null ? null : Number(row.byte_size),
    });
  } catch {
    throw new ApiException(
      503,
      "media_publication_failed",
      "The image could not be published. It remains pending; please retry approval.",
    );
  }

  try {
    const updated = await client.query<MediaRow>(
      `UPDATE commerce_media
          SET status = 'approved', bucket = $2, object_key = $3, updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'pending'
        RETURNING ${MEDIA_COLUMNS}`,
      [mediaId, storage.publicBucket, publicObjectKey(tenantId, row.public_path)],
    );
    if (!updated.rows[0]) {
      throw new Error("media status changed during publication");
    }
    await recordAudit(client, {
      action: "commerce.media_approved",
      objectType: "commerce_media",
      objectId: mediaId,
      payload: {
        businessId: row.business_id,
        publication: "published",
        publicPath: row.public_path,
      },
    });
    try {
      await storage.deleteQuarantineObject({
        authorisedTenantId: tenantId,
        objectKey: row.object_key,
      });
    } catch {
      structuredLog("warn", "storefront_media_quarantine_cleanup_failed", {
        media_id: mediaId,
      });
    }
    row = updated.rows[0];
    return row;
  } catch {
    try {
      await storage.deletePublicObject({
        authorisedTenantId: tenantId,
        publicPath: row.public_path,
      });
    } catch {
      structuredLog("warn", "storefront_media_publication_compensation_failed", {
        media_id: mediaId,
      });
    }
    throw new ApiException(
      503,
      "media_publication_failed",
      "The image could not be published. It remains pending; please retry approval.",
    );
  }
}

export async function rejectMedia(
  client: SessionQueryClient,
  mediaId: string,
  storageOverride?: CommerceMediaStorage,
) {
  await lockMedia(client, mediaId);
  const row = await loadMediaForMutation(client, mediaId);
  await requireCommercePermission(client, "commerce.media.write", row.business_id);
  if (row.status === "withdrawn") {
    return row;
  }
  if (row.status !== "pending") {
    throw new ApiException(409, "media_not_pending", "Only pending media can be rejected.");
  }
  const tenantId = await currentTenantId(client);
  if (row.bucket !== "external") {
    const storage = assertStorage(storageOverride);
    try {
      if (
        row.bucket === storage.quarantineBucket &&
        isQuarantineObjectKey(tenantId, row.object_key)
      ) {
        await storage.deleteQuarantineObject({
          authorisedTenantId: tenantId,
          objectKey: row.object_key,
        });
      } else if (
        row.bucket === storage.publicBucket &&
        isManagedPublicPath(row.public_path) &&
        row.object_key === publicObjectKey(tenantId, row.public_path)
      ) {
        await storage.deletePublicObject({
          authorisedTenantId: tenantId,
          publicPath: row.public_path,
        });
      } else {
        throw new ApiException(
          409,
          "media_cleanup_target_invalid",
          "Media is not in a quarantine location that can be rejected.",
        );
      }
    } catch (error) {
      if (error instanceof ApiException) throw error;
      throw new ApiException(
        503,
        "media_cleanup_failed",
        "The uploaded image could not be removed from quarantine. It remains pending; please retry.",
      );
    }
  }
  const updated = await client.query<MediaRow>(
    `UPDATE commerce_media
        SET status = 'withdrawn', updated_at = now()
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()
        AND status = 'pending'
      RETURNING ${MEDIA_COLUMNS}`,
    [mediaId],
  );
  if (!updated.rows[0]) {
    throw new ApiException(409, "media_not_pending", "Media is no longer pending.");
  }
  await recordAudit(client, {
    action: "commerce.media_rejected",
    objectType: "commerce_media",
    objectId: mediaId,
    payload: { businessId: row.business_id, status: "withdrawn" },
  });
  return updated.rows[0];
}

export async function withdrawMedia(
  client: SessionQueryClient,
  mediaId: string,
  storageOverride?: CommerceMediaStorage,
) {
  await lockMedia(client, mediaId);
  const row = await loadMediaForMutation(client, mediaId);
  await requireCommercePermission(client, "commerce.media.write", row.business_id);
  if (row.status === "withdrawn") {
    return row;
  }
  if (row.status !== "approved") {
    throw new ApiException(409, "media_not_approved", "Only approved media can be withdrawn.");
  }
  const tenantId = await currentTenantId(client);
  if (row.bucket !== "external") {
    const storage = assertStorage(storageOverride);
    try {
      if (
        row.visibility === "public" &&
        row.bucket === storage.publicBucket &&
        isManagedPublicPath(row.public_path) &&
        row.object_key === publicObjectKey(tenantId, row.public_path)
      ) {
        await storage.deletePublicObject({
          authorisedTenantId: tenantId,
          publicPath: row.public_path,
        });
      } else if (
        row.bucket === storage.quarantineBucket &&
        isQuarantineObjectKey(tenantId, row.object_key)
      ) {
        await storage.deleteQuarantineObject({
          authorisedTenantId: tenantId,
          objectKey: row.object_key,
        });
      } else {
        throw new ApiException(
          409,
          "media_cleanup_target_invalid",
          "Media is not in a location that can be withdrawn.",
        );
      }
    } catch (error) {
      if (error instanceof ApiException) throw error;
      throw new ApiException(
        503,
        "media_cleanup_failed",
        "The image could not be removed from public delivery. It remains approved; please retry withdrawal.",
      );
    }
  }
  const updated = await client.query<MediaRow>(
    `UPDATE commerce_media
        SET status = 'withdrawn', updated_at = now()
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()
        AND status = 'approved'
      RETURNING ${MEDIA_COLUMNS}`,
    [mediaId],
  );
  if (!updated.rows[0]) {
    throw new ApiException(409, "media_not_approved", "Media is no longer approved.");
  }
  await recordAudit(client, {
    action: "commerce.media_withdrawn",
    objectType: "commerce_media",
    objectId: mediaId,
    payload: { businessId: row.business_id },
  });
  return updated.rows[0];
}

export async function previewMedia(
  client: SessionQueryClient,
  mediaId: string,
  storageOverride?: CommerceMediaStorage,
) {
  const row = await loadMediaForMutation(client, mediaId);
  await requireCommercePermission(client, "commerce.media.write", row.business_id);
  if (row.status === "withdrawn") {
    throw new ApiException(409, "media_not_available", "Media has been withdrawn.");
  }
  if (row.bucket === "external") {
    const externalUrl = validateExternalMediaUrl(row.public_path);
    if (!externalUrl.ok) {
      throw new ApiException(409, "media_not_available", "Media preview is not available.");
    }
    return {
      url: row.public_path,
      expiresInSeconds: 0,
      bucket: row.bucket,
      objectKey: row.object_key,
      contentType: row.content_type,
      external: true,
    };
  }
  const tenantId = await currentTenantId(client);
  const configuration = assertMediaStorageConfigured();
  if (
    row.visibility === "public" &&
    row.status === "approved" &&
    row.bucket === configuration.publicBucket &&
    isManagedPublicPath(row.public_path) &&
    row.object_key === publicObjectKey(tenantId, row.public_path)
  ) {
    const base = process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim();
    if (!base) {
      throw new ApiException(
        503,
        "public_media_not_configured",
        "Public product-media base URL is not configured.",
      );
    }
    return {
      url: `${base.replace(/\/+$/, "")}/${publicObjectKey(tenantId, row.public_path)}`,
      expiresInSeconds: 0,
      bucket: row.bucket,
      objectKey: row.object_key,
      contentType: row.content_type,
      external: true,
    };
  }
  const storage = assertStorage(storageOverride);
  if (row.bucket !== storage.quarantineBucket || !isQuarantineObjectKey(tenantId, row.object_key)) {
    throw new ApiException(409, "media_not_available", "Media preview is not available.");
  }
  try {
    const preview = await storage.createQuarantineDownload({
      authorisedTenantId: tenantId,
      objectKey: row.object_key,
      expiresInSeconds: 300,
    });
    return {
      ...preview,
      contentType: row.content_type,
      external: false,
    };
  } catch {
    throw new ApiException(
      503,
      "media_preview_unavailable",
      "A preview link could not be prepared.",
    );
  }
}

export interface CleanupAbandonedResult {
  scanned: number;
  withdrawn: number;
  failed: number;
  skipped: number;
}

/**
 * Cleans pending managed media older than the configured quarantine retention window
 * inside the current tenant/operator context. Used by the authenticated maintenance
 * endpoint; the scheduled maintenance service performs the same cleanup across tenants.
 */
export async function cleanupAbandonedMedia(
  client: SessionQueryClient,
  options: { retentionHours?: number; limit?: number; storage?: CommerceMediaStorage } = {},
): Promise<CleanupAbandonedResult> {
  const retentionHours = options.retentionHours ?? quarantineRetentionHours(process.env);
  const limit = Math.min(MAX_CLEANUP_ROWS, Math.max(1, options.limit ?? 50));
  const tenantId = await currentTenantId(client);
  const candidateResult = await client.query<MediaRow>(
    `SELECT ${MEDIA_COLUMNS}
       FROM commerce_media
      WHERE tenant_id = bomi.current_tenant_id()
        AND status = 'pending'
        AND bucket <> 'external'
        AND created_at < now() - make_interval(hours => $1)
      ORDER BY created_at ASC, id ASC
      LIMIT $2`,
    [retentionHours, limit],
  );
  const candidates = candidateResult.rows;
  if (candidates.length === 0) {
    return { scanned: 0, withdrawn: 0, failed: 0, skipped: 0 };
  }
  const storage = assertStorage(options.storage);
  let withdrawn = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of candidates) {
    try {
      await requireCommercePermission(client, "commerce.media.write", row.business_id);
    } catch {
      skipped += 1;
      continue;
    }
    try {
      if (
        row.bucket === storage.quarantineBucket &&
        isQuarantineObjectKey(tenantId, row.object_key)
      ) {
        await storage.deleteQuarantineObject({
          authorisedTenantId: tenantId,
          objectKey: row.object_key,
        });
      } else if (
        row.bucket === storage.publicBucket &&
        isManagedPublicPath(row.public_path) &&
        row.object_key === publicObjectKey(tenantId, row.public_path)
      ) {
        await storage.deletePublicObject({
          authorisedTenantId: tenantId,
          publicPath: row.public_path,
        });
      } else {
        failed += 1;
        continue;
      }
      const updated = await client.query<{ id: string }>(
        `UPDATE commerce_media
            SET status = 'withdrawn', updated_at = now()
          WHERE id = $1::uuid
            AND tenant_id = bomi.current_tenant_id()
            AND status = 'pending'
          RETURNING id`,
        [row.id],
      );
      if (!updated.rows[0]) {
        skipped += 1;
        continue;
      }
      await recordAudit(client, {
        action: "commerce.media_quarantine_expired",
        objectType: "commerce_media",
        objectId: row.id,
        payload: { businessId: row.business_id, reason: "retention_expired" },
      });
      withdrawn += 1;
    } catch (error) {
      failed += 1;
      structuredLog("warn", "storefront_media_quarantine_cleanup_failed", {
        media_id: row.id,
      });
      if (error instanceof ApiException && error.code === "public_media_not_configured") {
        throw error;
      }
    }
  }
  return { scanned: candidates.length, withdrawn, failed, skipped };
}

/**
 * Scheduled maintenance cleanup across tenants. The security-definer database helpers
 * return only pending managed media candidates older than the retention window; the
 * application deletes the private object first, then marks the record withdrawn.
 */
export async function cleanupExpiredQuarantineAcrossTenants(
  client: SessionQueryClient,
  options: { retentionHours?: number; storage?: CommerceMediaStorage } = {},
): Promise<CleanupAbandonedResult> {
  const retentionHours = options.retentionHours ?? quarantineRetentionHours(process.env);
  const candidates = await client.query<{
    media_id: string;
    tenant_id: string;
    business_id: string;
    bucket: string;
    object_key: string;
    public_path: string;
  }>(
    "SELECT media_id, tenant_id, business_id, bucket, object_key, public_path FROM bomi.storefront_media_quarantine_candidates($1)",
    [retentionHours],
  );
  if (candidates.rows.length === 0) {
    return { scanned: 0, withdrawn: 0, failed: 0, skipped: 0 };
  }
  const storage = assertStorage(options.storage);
  let withdrawn = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of candidates.rows) {
    try {
      if (
        row.bucket === storage.quarantineBucket &&
        isQuarantineObjectKey(row.tenant_id, row.object_key)
      ) {
        await storage.deleteQuarantineObject({
          authorisedTenantId: row.tenant_id,
          objectKey: row.object_key,
        });
      } else if (
        row.bucket === storage.publicBucket &&
        isManagedPublicPath(row.public_path) &&
        row.object_key === publicObjectKey(row.tenant_id, row.public_path)
      ) {
        await storage.deletePublicObject({
          authorisedTenantId: row.tenant_id,
          publicPath: row.public_path,
        });
      } else {
        failed += 1;
        structuredLog("warn", "storefront_media_quarantine_cleanup_failed", {
          media_id: row.media_id,
        });
        continue;
      }
      const expired = await client.query<{ expired: boolean }>(
        "SELECT bomi.storefront_media_quarantine_expire($1::uuid, $2) AS expired",
        [row.media_id, retentionHours],
      );
      if (expired.rows[0]?.expired === true) withdrawn += 1;
      else skipped += 1;
    } catch {
      failed += 1;
      structuredLog("warn", "storefront_media_quarantine_cleanup_failed", {
        media_id: row.media_id,
      });
    }
  }
  return { scanned: candidates.rows.length, withdrawn, failed, skipped };
}

export function mediaPublicObjectKeyForTests(tenantId: string, publicPath: string) {
  return publicObjectKey(tenantId, publicPath);
}

export function mediaIsPublicObjectKeyForTests(tenantId: string, objectKey: string) {
  return isPublicCommerceObjectKey(tenantId, objectKey);
}
