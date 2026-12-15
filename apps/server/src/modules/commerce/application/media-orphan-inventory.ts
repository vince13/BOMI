import { randomUUID } from "node:crypto";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  isManagedPublicPath,
  isPublicCommerceObjectKey,
  isQuarantineObjectKey,
  type CommerceMediaStorage,
  type MediaBucketObject,
} from "../../../infrastructure/storage/r2-media-storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrphanMediaClassification =
  | "linked_approved_media"
  | "linked_unpublished_media"
  | "orphaned_no_database_record"
  | "unknown_ownership_or_unsafe_path";

export interface OrphanInventoryObjectOutcome {
  bucket: "public" | "quarantine";
  key: string;
  size: number | null;
  lastModified: string | null;
  classification: OrphanMediaClassification;
  tenantId: string | null;
  mediaId: string | null;
  businessId: string | null;
  status: string | null;
  visibility: string | null;
  publicPath: string | null;
  productLinkCount: number | null;
  publishedProductLinkCount: number | null;
  note?: string;
}

export interface OrphanInventoryReport {
  runId: string;
  mode: "orphan_inventory_dry_run";
  publicBucket: string;
  quarantineBucket: string;
  quarantineSharedWithEvidence: boolean;
  startedAt: string;
  completedAt: string;
  counts: {
    publicObjectsListed: number;
    quarantineObjectsListed: number;
    linkedApprovedMedia: number;
    linkedUnpublishedMedia: number;
    orphanedNoDatabaseRecord: number;
    unknownOwnershipOrUnsafePath: number;
    truncated: boolean;
  };
  objects: OrphanInventoryObjectOutcome[];
}

interface MediaRecordRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  business_id: string;
  bucket: string;
  object_key: string;
  public_path: string;
  visibility: string;
  status: string;
  product_link_count: number | string;
  published_link_count: number | string;
}

function managedTenantForKey(bucket: "public" | "quarantine", key: string): string | null {
  const tenantId = key.split("/", 1)[0] ?? "";
  if (!UUID.test(tenantId)) return null;
  if (bucket === "public") {
    if (!isPublicCommerceObjectKey(tenantId, key)) return null;
    const relative = key.slice(tenantId.length + 1);
    return isManagedPublicPath(relative) && key === `${tenantId}/${relative}` ? tenantId : null;
  }
  return isQuarantineObjectKey(tenantId, key) ? tenantId : null;
}

/**
 * Read-only dry-run orphan inventory across the public product-media bucket and the
 * private quarantine location. It lists objects and compares exact bucket+object_key
 * records in commerce_media. It never deletes, copies or mutates any object or record.
 * When quarantine shares the private evidence bucket, listing is scoped to each known
 * tenant's commerce-quarantine/ prefix so evidence object keys are not enumerated.
 */
export async function inventoryMediaBucketOrphans(input: {
  client: SessionQueryClient;
  storage: CommerceMediaStorage;
  publicBucket: string;
  quarantineBucket: string;
  quarantineSharedWithEvidence: boolean;
  runId?: string;
  maxObjectsPerBucket?: number;
  tenantIds?: readonly string[];
}): Promise<OrphanInventoryReport> {
  if (!input.publicBucket || !input.quarantineBucket) {
    throw new Error("Public and quarantine buckets are required for orphan inventory");
  }
  const runId = input.runId ?? randomUUID();
  const startedAt = new Date().toISOString();
  const limit = Math.min(10_000, Math.max(1, input.maxObjectsPerBucket ?? 2_000));
  const mediaResult = await input.client.query<MediaRecordRow>(
    `SELECT media.id, media.tenant_id, media.business_id, media.bucket, media.object_key,
            media.public_path, media.visibility, media.status,
            (SELECT count(*)::int
               FROM commerce_product_media AS product_media
              WHERE product_media.tenant_id = media.tenant_id
                AND product_media.media_id = media.id) AS product_link_count,
            (SELECT count(*)::int
               FROM commerce_product_media AS product_media
               JOIN commerce_products AS product
                 ON product.id = product_media.product_id
                AND product.tenant_id = product_media.tenant_id
               JOIN commerce_storefront_catalogue AS catalogue
                 ON catalogue.product_id = product_media.product_id
                AND catalogue.tenant_id = product_media.tenant_id
              WHERE product_media.tenant_id = media.tenant_id
                AND product_media.media_id = media.id
                AND product.status = 'active'
                AND catalogue.status = 'published') AS published_link_count
       FROM commerce_media AS media
      ORDER BY media.tenant_id ASC, media.id ASC`,
  );
  const byLocation = new Map<string, MediaRecordRow>();
  const byObjectKey = new Map<string, MediaRecordRow[]>();
  for (const record of mediaResult.rows) {
    byLocation.set(`${record.bucket}\u0000${record.object_key}`, record);
    const list = byObjectKey.get(record.object_key) ?? [];
    list.push(record);
    byObjectKey.set(record.object_key, list);
  }
  let truncated = false;
  const publicListing = await input.storage.listObjects({
    bucket: "public",
    maxObjects: limit,
  });
  truncated = publicListing.truncated;
  const publicObjects: MediaBucketObject[] = [...publicListing.objects];
  const quarantineObjects: MediaBucketObject[] = [];
  if (input.quarantineSharedWithEvidence) {
    const tenantIds =
      input.tenantIds ??
      (await input.client.query<{ id: string }>("SELECT id FROM tenants ORDER BY id ASC")).rows.map(
        (row) => row.id,
      );
    let remaining = limit;
    for (const tenantId of tenantIds) {
      if (remaining <= 0) {
        truncated = true;
        break;
      }
      const page = await input.storage.listObjects({
        bucket: "quarantine",
        prefix: `${tenantId}/commerce-quarantine/`,
        maxObjects: remaining,
      });
      quarantineObjects.push(...page.objects);
      remaining -= page.objects.length;
      if (page.truncated) {
        truncated = true;
        break;
      }
    }
  } else {
    const listing = await input.storage.listObjects({
      bucket: "quarantine",
      maxObjects: limit,
    });
    quarantineObjects.push(...listing.objects);
    if (listing.truncated) truncated = true;
  }
  const objects: OrphanInventoryObjectOutcome[] = [];
  const counts = {
    publicObjectsListed: publicObjects.length,
    quarantineObjectsListed: quarantineObjects.length,
    linkedApprovedMedia: 0,
    linkedUnpublishedMedia: 0,
    orphanedNoDatabaseRecord: 0,
    unknownOwnershipOrUnsafePath: 0,
    truncated,
  };
  const consider = (bucket: "public" | "quarantine", object: MediaBucketObject) => {
    const bucketName = bucket === "public" ? input.publicBucket : input.quarantineBucket;
    const tenantId = managedTenantForKey(bucket, object.key);
    const base = {
      bucket,
      key: object.key,
      size: object.size,
      lastModified: object.lastModified,
    };
    if (!tenantId) {
      counts.unknownOwnershipOrUnsafePath += 1;
      objects.push({
        ...base,
        classification: "unknown_ownership_or_unsafe_path",
        tenantId: UUID.test(object.key.split("/", 1)[0] ?? "")
          ? (object.key.split("/", 1)[0] ?? null)
          : null,
        mediaId: null,
        businessId: null,
        status: null,
        visibility: null,
        publicPath: null,
        productLinkCount: null,
        publishedProductLinkCount: null,
        note: "Object key is outside a valid tenant managed media prefix.",
      });
      return;
    }
    const record = byLocation.get(`${bucketName}\u0000${object.key}`);
    if (!record) {
      const otherBucketRecords = (byObjectKey.get(object.key) ?? []).filter(
        (candidate) => candidate.bucket !== bucketName,
      );
      counts.orphanedNoDatabaseRecord += 1;
      objects.push({
        ...base,
        classification: "orphaned_no_database_record",
        tenantId,
        mediaId: null,
        businessId: null,
        status: null,
        visibility: null,
        publicPath: null,
        productLinkCount: null,
        publishedProductLinkCount: null,
        ...(otherBucketRecords.length > 0
          ? { note: "Matching object_key exists in commerce_media under a different bucket." }
          : {}),
      });
      return;
    }
    if (record.tenant_id !== tenantId) {
      counts.unknownOwnershipOrUnsafePath += 1;
      objects.push({
        ...base,
        classification: "unknown_ownership_or_unsafe_path",
        tenantId,
        mediaId: record.id,
        businessId: record.business_id,
        status: record.status,
        visibility: record.visibility,
        publicPath: record.public_path,
        productLinkCount: Number(record.product_link_count ?? 0),
        publishedProductLinkCount: Number(record.published_link_count ?? 0),
        note: "Object key tenant does not match database media tenant ownership.",
      });
      return;
    }
    const approvedPublic = record.status === "approved" && record.visibility === "public";
    if (approvedPublic) counts.linkedApprovedMedia += 1;
    else counts.linkedUnpublishedMedia += 1;
    objects.push({
      ...base,
      classification: approvedPublic ? "linked_approved_media" : "linked_unpublished_media",
      tenantId,
      mediaId: record.id,
      businessId: record.business_id,
      status: record.status,
      visibility: record.visibility,
      publicPath: record.public_path,
      productLinkCount: Number(record.product_link_count ?? 0),
      publishedProductLinkCount: Number(record.published_link_count ?? 0),
    });
  };
  for (const object of publicObjects) consider("public", object);
  for (const object of quarantineObjects) consider("quarantine", object);
  return {
    runId,
    mode: "orphan_inventory_dry_run",
    publicBucket: input.publicBucket,
    quarantineBucket: input.quarantineBucket,
    quarantineSharedWithEvidence: input.quarantineSharedWithEvidence,
    startedAt,
    completedAt: new Date().toISOString(),
    counts,
    objects,
  };
}
