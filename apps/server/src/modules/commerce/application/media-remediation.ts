import { randomUUID } from "node:crypto";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  isManagedPublicPath,
  isPublicCommerceObjectKey,
  publicObjectKey,
  type CommerceMediaStorage,
} from "../../../infrastructure/storage/r2-media-storage";
import { structuredLog } from "../../../infrastructure/observability/structured-log";

export type RemediationMode = "dry_run" | "apply";

export interface LegacyPublicMediaRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  bucket: string;
  object_key: string;
  public_path: string;
  content_type: string;
  byte_size: number | null;
  visibility: string;
  status: string;
  created_at: unknown;
  remediation_recorded?: boolean;
}

export type LegacyMediaClassification =
  | "preserve_approved_public"
  | "move_pending_to_quarantine"
  | "move_private_approved_to_quarantine"
  | "remove_withdrawn_public"
  | "already_removed_public_copy"
  | "manual_review_invalid_path"
  | "manual_review_unknown_state";

export interface AnonymousAccessResult {
  status: number | null;
  accessible: boolean | null;
  error?: string;
}

export type VerifyAnonymousAccess = (
  tenantId: string,
  publicPath: string,
) => Promise<AnonymousAccessResult>;

export interface LegacyRemediationObjectOutcome {
  mediaId: string;
  tenantId: string;
  businessId: string;
  bucket: string;
  objectKey: string;
  publicPath: string;
  status: string;
  visibility: string;
  contentType: string;
  byteSize: number | null;
  classification: LegacyMediaClassification;
  outcome: string;
  previousBucket: string;
  previousObjectKey: string;
  newBucket: string | null;
  newObjectKey: string | null;
  anonymousGetStatus: number | null;
  anonymousAccessible: boolean | null;
  verificationError?: string;
  auditRecorded: boolean;
  error?: string;
}

export interface LegacyRemediationCounts {
  inventory: number;
  unpublishedManagedObjects: number;
  preservedApprovedPublic: number;
  plannedMoveToQuarantine: number;
  plannedRemovePublicCopy: number;
  manualReview: number;
  movedToQuarantine: number;
  removedPublicCopy: number;
  alreadyRemoved: number;
  failed: number;
  verificationFailed: number;
}

export interface LegacyRemediationReport {
  runId: string;
  mode: RemediationMode;
  publicBucket: string;
  quarantineBucket: string;
  startedAt: string;
  completedAt: string;
  counts: LegacyRemediationCounts;
  objects: LegacyRemediationObjectOutcome[];
}

export function classifyLegacyPublicMedia(
  row: Pick<
    LegacyPublicMediaRow,
    | "tenant_id"
    | "bucket"
    | "object_key"
    | "public_path"
    | "status"
    | "visibility"
    | "remediation_recorded"
  >,
  publicBucket: string,
): LegacyMediaClassification {
  if (
    row.bucket !== publicBucket ||
    !isManagedPublicPath(row.public_path) ||
    !isPublicCommerceObjectKey(row.tenant_id, row.object_key) ||
    row.object_key !== publicObjectKey(row.tenant_id, row.public_path)
  ) {
    return "manual_review_invalid_path";
  }
  if (row.status === "approved" && row.visibility === "public") {
    return "preserve_approved_public";
  }
  if (row.status === "pending") {
    return "move_pending_to_quarantine";
  }
  if (row.status === "approved" && row.visibility === "private") {
    return "move_private_approved_to_quarantine";
  }
  if (row.status === "withdrawn") {
    return row.remediation_recorded ? "already_removed_public_copy" : "remove_withdrawn_public";
  }
  return "manual_review_unknown_state";
}

function emptyCounts(): LegacyRemediationCounts {
  return {
    inventory: 0,
    unpublishedManagedObjects: 0,
    preservedApprovedPublic: 0,
    plannedMoveToQuarantine: 0,
    plannedRemovePublicCopy: 0,
    manualReview: 0,
    movedToQuarantine: 0,
    removedPublicCopy: 0,
    alreadyRemoved: 0,
    failed: 0,
    verificationFailed: 0,
  };
}

async function checkAnonymousAccess(
  verify: VerifyAnonymousAccess | undefined,
  tenantId: string,
  publicPath: string,
): Promise<AnonymousAccessResult> {
  if (!verify) return { status: null, accessible: null };
  try {
    return await verify(tenantId, publicPath);
  } catch {
    return { status: null, accessible: null, error: "anonymous_check_failed" };
  }
}

async function recordRemediationAudit(
  client: SessionQueryClient,
  row: LegacyPublicMediaRow,
  payload: Record<string, unknown>,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_events
       (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
     VALUES ($1::uuid, NULL, 'commerce.media_legacy_public_remediation', 'commerce_media', $2::uuid, $3::jsonb)`,
    [row.tenant_id, row.id, JSON.stringify(payload)],
  );
}

/**
 * Inventories and optionally remediates legacy managed media records whose object currently
 * lives in the public bucket. Dry-run never mutates DB or object storage. Apply mode requires
 * a configured media storage adapter and a post-operation anonymous-access verifier.
 *
 * Policy:
 *  - approved + public + matching tenant/commerce paths: preserved untouched.
 *  - pending: object copied to private quarantine, public copy deleted, DB updated to quarantine.
 *  - approved + private: object copied to private quarantine, public copy deleted, DB updated.
 *  - withdrawn/rejected: public copy deleted; record metadata preserved and audit outcome recorded.
 *  - invalid/mismatched paths or unknown state: manual review, never touched.
 */
export async function remediateLegacyPublicMedia(input: {
  client: SessionQueryClient;
  mode: RemediationMode;
  publicBucket: string;
  quarantineBucket: string;
  storage?: CommerceMediaStorage;
  verifyAnonymousAccess?: VerifyAnonymousAccess;
  runId?: string;
  limit?: number;
}): Promise<LegacyRemediationReport> {
  if (!input.publicBucket || !input.quarantineBucket) {
    throw new Error("Public and quarantine buckets are required for legacy media remediation");
  }
  if (input.publicBucket === input.quarantineBucket) {
    throw new Error("Public and quarantine buckets must be distinct");
  }
  if (input.mode === "apply") {
    if (!input.storage) throw new Error("Media storage is required for apply mode");
    if (!input.verifyAnonymousAccess) {
      throw new Error("Anonymous access verification is required for apply mode");
    }
  }
  const runId = input.runId ?? randomUUID();
  const startedAt = new Date().toISOString();
  const limit = Math.min(2000, Math.max(1, input.limit ?? 500));
  const inventory = await input.client.query<LegacyPublicMediaRow>(
    `SELECT media.id, media.tenant_id, media.business_id, media.bucket, media.object_key,
            media.public_path, media.content_type, media.byte_size, media.visibility, media.status,
            media.created_at,
            EXISTS (
              SELECT 1
                FROM audit_events AS audit
               WHERE audit.tenant_id = media.tenant_id
                 AND audit.object_type = 'commerce_media'
                 AND audit.object_id = media.id
                 AND audit.action = 'commerce.media_legacy_public_remediation'
                 AND audit.payload->>'outcome' = 'removed_public_copy'
            ) AS remediation_recorded
       FROM commerce_media AS media
      WHERE media.bucket = $1
      ORDER BY media.created_at ASC, media.id ASC
      LIMIT $2`,
    [input.publicBucket, limit],
  );
  const objects: LegacyRemediationObjectOutcome[] = [];
  const counts = emptyCounts();
  counts.inventory = inventory.rows.length;
  for (const row of inventory.rows) {
    const classification = classifyLegacyPublicMedia(row, input.publicBucket);
    const base: LegacyRemediationObjectOutcome = {
      mediaId: row.id,
      tenantId: row.tenant_id,
      businessId: row.business_id,
      bucket: row.bucket,
      objectKey: row.object_key,
      publicPath: row.public_path,
      status: row.status,
      visibility: row.visibility,
      contentType: row.content_type,
      byteSize: row.byte_size === null ? null : Number(row.byte_size),
      classification,
      outcome: "manual_review",
      previousBucket: row.bucket,
      previousObjectKey: row.object_key,
      newBucket: null,
      newObjectKey: null,
      anonymousGetStatus: null,
      anonymousAccessible: null,
      auditRecorded: false,
    };
    if (
      classification === "move_pending_to_quarantine" ||
      classification === "move_private_approved_to_quarantine" ||
      classification === "remove_withdrawn_public" ||
      classification === "already_removed_public_copy"
    ) {
      counts.unpublishedManagedObjects += 1;
    }
    if (classification === "preserve_approved_public") {
      counts.preservedApprovedPublic += 1;
      objects.push({
        ...base,
        outcome: input.mode === "dry_run" ? "planned_preserve_approved" : "preserved_approved",
      });
      continue;
    }
    if (
      classification === "manual_review_invalid_path" ||
      classification === "manual_review_unknown_state"
    ) {
      counts.manualReview += 1;
      objects.push(base);
      continue;
    }
    if (
      classification === "move_pending_to_quarantine" ||
      classification === "move_private_approved_to_quarantine"
    ) {
      if (input.mode === "dry_run") {
        counts.plannedMoveToQuarantine += 1;
        const verification = await checkAnonymousAccess(
          input.verifyAnonymousAccess,
          row.tenant_id,
          row.public_path,
        );
        if (verification.accessible === true) counts.verificationFailed += 1;
        objects.push({
          ...base,
          outcome: "planned_move_to_quarantine",
          anonymousGetStatus: verification.status,
          anonymousAccessible: verification.accessible,
          ...(verification.error ? { verificationError: verification.error } : {}),
        });
        continue;
      }
      const storage = input.storage!;
      try {
        const moved = await storage.quarantineLegacyPublicObject({
          authorisedTenantId: row.tenant_id,
          publicPath: row.public_path,
          expectedContentType: row.content_type,
          expectedByteSize: row.byte_size === null ? null : Number(row.byte_size),
        });
        const verification = await checkAnonymousAccess(
          input.verifyAnonymousAccess,
          row.tenant_id,
          row.public_path,
        );
        if (verification.accessible !== false) counts.verificationFailed += 1;
        const auditPayload = {
          runId,
          outcome: "moved_to_quarantine",
          classification,
          previousBucket: row.bucket,
          previousObjectKey: row.object_key,
          newBucket: moved.bucket,
          newObjectKey: moved.objectKey,
          publicPath: row.public_path,
          status: row.status,
          visibility: row.visibility,
          anonymousGetStatus: verification.status,
          anonymousAccessible: verification.accessible,
        };
        await input.client.query("BEGIN");
        try {
          const updated = await input.client.query<{ id: string }>(
            `UPDATE commerce_media
                SET bucket = $3, object_key = $4, updated_at = now()
              WHERE id = $1::uuid
                AND tenant_id = $2::uuid
                AND bucket = $5
                AND object_key = $6
                AND status = $7
                AND visibility = $8
              RETURNING id`,
            [
              row.id,
              row.tenant_id,
              moved.bucket,
              moved.objectKey,
              row.bucket,
              row.object_key,
              row.status,
              row.visibility,
            ],
          );
          if (updated.rows.length !== 1) {
            await input.client.query("ROLLBACK");
            counts.failed += 1;
            objects.push({
              ...base,
              outcome: "failed",
              error: "media_record_changed_during_remediation",
              anonymousGetStatus: verification.status,
              anonymousAccessible: verification.accessible,
            });
            continue;
          }
          await recordRemediationAudit(input.client, row, auditPayload);
          await input.client.query("COMMIT");
        } catch (error) {
          await input.client.query("ROLLBACK").catch(() => undefined);
          structuredLog("warn", "storefront_media_remediation_db_failed", {
            media_id: row.id,
          });
          counts.failed += 1;
          objects.push({
            ...base,
            outcome: "failed",
            error: error instanceof Error ? error.message : "remediation_db_failed",
            anonymousGetStatus: verification.status,
            anonymousAccessible: verification.accessible,
          });
          continue;
        }
        counts.movedToQuarantine += 1;
        objects.push({
          ...base,
          outcome: "moved_to_quarantine",
          newBucket: moved.bucket,
          newObjectKey: moved.objectKey,
          anonymousGetStatus: verification.status,
          anonymousAccessible: verification.accessible,
          ...(verification.error ? { verificationError: verification.error } : {}),
          auditRecorded: true,
        });
      } catch (error) {
        counts.failed += 1;
        objects.push({
          ...base,
          outcome: "failed",
          error: error instanceof Error ? error.message : "remediation_move_failed",
        });
      }
      continue;
    }
    // Withdrawn/rejected public objects (or already-remediated rows whose public URL is
    // reachable again).
    if (input.mode === "dry_run") {
      if (classification === "already_removed_public_copy") {
        const verification = await checkAnonymousAccess(
          input.verifyAnonymousAccess,
          row.tenant_id,
          row.public_path,
        );
        if (verification.accessible === true) counts.verificationFailed += 1;
        objects.push({
          ...base,
          outcome: "already_removed_public_copy",
          anonymousGetStatus: verification.status,
          anonymousAccessible: verification.accessible,
          ...(verification.error ? { verificationError: verification.error } : {}),
        });
        continue;
      }
      counts.plannedRemovePublicCopy += 1;
      const verification = await checkAnonymousAccess(
        input.verifyAnonymousAccess,
        row.tenant_id,
        row.public_path,
      );
      if (verification.accessible === true) counts.verificationFailed += 1;
      objects.push({
        ...base,
        outcome: "planned_remove_public_copy",
        anonymousGetStatus: verification.status,
        anonymousAccessible: verification.accessible,
        ...(verification.error ? { verificationError: verification.error } : {}),
      });
      continue;
    }
    const storage = input.storage!;
    if (classification === "already_removed_public_copy") {
      const before = await checkAnonymousAccess(
        input.verifyAnonymousAccess,
        row.tenant_id,
        row.public_path,
      );
      if (before.accessible === false) {
        counts.alreadyRemoved += 1;
        objects.push({
          ...base,
          outcome: "already_removed_public_copy",
          anonymousGetStatus: before.status,
          anonymousAccessible: before.accessible,
          ...(before.error ? { verificationError: before.error } : {}),
        });
        continue;
      }
    }
    try {
      await storage.deletePublicObject({
        authorisedTenantId: row.tenant_id,
        publicPath: row.public_path,
      });
      const verification = await checkAnonymousAccess(
        input.verifyAnonymousAccess,
        row.tenant_id,
        row.public_path,
      );
      if (verification.accessible !== false) counts.verificationFailed += 1;
      const auditPayload = {
        runId,
        outcome: "removed_public_copy",
        classification,
        previousBucket: row.bucket,
        previousObjectKey: row.object_key,
        publicPath: row.public_path,
        status: row.status,
        visibility: row.visibility,
        anonymousGetStatus: verification.status,
        anonymousAccessible: verification.accessible,
      };
      await input.client.query("BEGIN");
      try {
        await recordRemediationAudit(input.client, row, auditPayload);
        await input.client.query("COMMIT");
      } catch (error) {
        await input.client.query("ROLLBACK").catch(() => undefined);
        counts.failed += 1;
        objects.push({
          ...base,
          outcome: "failed",
          error: error instanceof Error ? error.message : "remediation_audit_failed",
          anonymousGetStatus: verification.status,
          anonymousAccessible: verification.accessible,
        });
        continue;
      }
      counts.removedPublicCopy += 1;
      objects.push({
        ...base,
        outcome: "removed_public_copy",
        anonymousGetStatus: verification.status,
        anonymousAccessible: verification.accessible,
        ...(verification.error ? { verificationError: verification.error } : {}),
        auditRecorded: true,
      });
    } catch (error) {
      counts.failed += 1;
      objects.push({
        ...base,
        outcome: "failed",
        error: error instanceof Error ? error.message : "remediation_delete_failed",
      });
    }
  }
  return {
    runId,
    mode: input.mode,
    publicBucket: input.publicBucket,
    quarantineBucket: input.quarantineBucket,
    startedAt,
    completedAt: new Date().toISOString(),
    counts,
    objects,
  };
}
