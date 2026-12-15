import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  buildR2GetParameters,
  buildR2PutParameters,
  readR2Configuration,
  type R2GetParameters,
  type R2PutParameters,
} from "./r2-object-storage";

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PUBLIC_PATH =
  /^commerce\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_PRESIGN_SECONDS = 900;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export class MediaObjectMissingError extends Error {
  constructor(message = "Media object was not found") {
    super(message);
    this.name = "MediaObjectMissingError";
  }
}

export type CommerceMediaStorageConfiguration =
  | {
      ok: true;
      accountId: string;
      accessKeyId: string;
      secretAccessKey: string;
      publicBucket: string;
      quarantineBucket: string;
    }
  | { ok: false; reason: "not_configured" };

/**
 * Reads server-only R2 settings for product media.
 * Quarantine defaults to the existing private evidence bucket (R2_BUCKET) under a
 * dedicated tenant/commerce-quarantine prefix. A separate private quarantine bucket may
 * be configured with COMMERCE_MEDIA_QUARANTINE_BUCKET. The public bucket must always be
 * distinct and is only written after an explicit approval.
 */
export function readCommerceMediaStorageConfiguration(env: {
  [key: string]: string | undefined;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  COMMERCE_MEDIA_QUARANTINE_BUCKET?: string;
  COMMERCE_PUBLIC_MEDIA_BUCKET?: string;
}): CommerceMediaStorageConfiguration {
  const publicBucket = env.COMMERCE_PUBLIC_MEDIA_BUCKET?.trim();
  const evidenceBucket = env.R2_BUCKET?.trim();
  const quarantineBucket = env.COMMERCE_MEDIA_QUARANTINE_BUCKET?.trim() || evidenceBucket || "";
  if (!publicBucket || !quarantineBucket || publicBucket === quarantineBucket) {
    return { ok: false, reason: "not_configured" };
  }
  const base = readR2Configuration({
    R2_ACCOUNT_ID: env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: quarantineBucket,
  });
  if (!base.ok) return base;
  return {
    ok: true,
    accountId: base.accountId,
    accessKeyId: base.accessKeyId,
    secretAccessKey: base.secretAccessKey,
    publicBucket,
    quarantineBucket,
  };
}

export function isManagedPublicPath(publicPath: string): boolean {
  return PUBLIC_PATH.test(publicPath);
}

export function quarantinePrefix(tenantId: string): string {
  return `${tenantId}/commerce-quarantine/`;
}

export function publicObjectKey(tenantId: string, publicPath: string): string {
  return `${tenantId}/${publicPath}`;
}

export function isQuarantineObjectKey(tenantId: string, objectKey: string): boolean {
  if (!TENANT_ID.test(tenantId)) return false;
  if (!objectKey.startsWith(quarantinePrefix(tenantId))) return false;
  const filename = objectKey.slice(quarantinePrefix(tenantId).length);
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/.test(filename) &&
    !objectKey.includes("..") &&
    !objectKey.includes("\\") &&
    !objectKey.includes("%")
  );
}

export function isPublicCommerceObjectKey(tenantId: string, objectKey: string): boolean {
  if (!TENANT_ID.test(tenantId)) return false;
  if (!objectKey.startsWith(`${tenantId}/commerce/`)) return false;
  const relative = objectKey.slice(tenantId.length + 1);
  return isManagedPublicPath(relative) && !relative.includes("..");
}

export function plannedPublicPathForQuarantineKey(
  tenantId: string,
  objectKey: string,
): string | null {
  if (!isQuarantineObjectKey(tenantId, objectKey)) return null;
  const filename = objectKey.slice(quarantinePrefix(tenantId).length);
  return `commerce/${filename}`;
}

export interface MediaUploadIntent {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresInSeconds: number;
  bucket: string;
  objectKey: string;
}

export interface MediaObjectMetadata {
  contentType: string | null;
  contentLength: number | null;
}

export interface MediaBucketObject {
  key: string;
  size: number | null;
  lastModified: string | null;
}

export interface CommerceMediaStorage {
  readonly publicBucket: string;
  readonly quarantineBucket: string;
  createQuarantineUpload(request: {
    authorisedTenantId: string;
    objectKey: string;
    contentType: string;
    byteSize: number;
    checksumSha256: string;
    expiresInSeconds?: number;
  }): Promise<MediaUploadIntent>;
  createQuarantineDownload(request: {
    authorisedTenantId: string;
    objectKey: string;
    expiresInSeconds?: number;
  }): Promise<{ url: string; expiresInSeconds: number; bucket: string; objectKey: string }>;
  publishObject(request: {
    authorisedTenantId: string;
    sourceBucket: string;
    sourceKey: string;
    publicPath: string;
    expectedContentType?: string;
    expectedByteSize?: number | null;
  }): Promise<{ bucket: string; objectKey: string }>;
  deleteQuarantineObject(request: { authorisedTenantId: string; objectKey: string }): Promise<void>;
  deletePublicObject(request: { authorisedTenantId: string; publicPath: string }): Promise<void>;
  quarantineLegacyPublicObject(request: {
    authorisedTenantId: string;
    publicPath: string;
    expectedContentType?: string;
    expectedByteSize?: number | null;
  }): Promise<{
    bucket: string;
    objectKey: string;
    outcome: "moved" | "already_quarantined";
  }>;
  listObjects(request: {
    bucket: "public" | "quarantine";
    prefix?: string;
    maxObjects?: number;
  }): Promise<{ objects: MediaBucketObject[]; truncated: boolean }>;
}

export interface R2MediaStorageCallbacks {
  presignPut: (bucket: string, parameters: R2PutParameters) => Promise<string>;
  presignGet: (bucket: string, parameters: R2GetParameters) => Promise<string>;
  headObject: (input: { bucket: string; key: string }) => Promise<MediaObjectMetadata>;
  copyObject: (input: {
    sourceBucket: string;
    sourceKey: string;
    destinationBucket: string;
    destinationKey: string;
  }) => Promise<void>;
  deleteObject: (input: { bucket: string; key: string }) => Promise<void>;
  listObjects?: (input: {
    bucket: string;
    prefix?: string;
    continuationToken?: string;
  }) => Promise<{
    objects: MediaBucketObject[];
    nextContinuationToken?: string;
  }>;
}

function validateImageMetadata(
  metadata: MediaObjectMetadata,
  expectedContentType?: string,
  expectedByteSize?: number | null,
): void {
  const contentType = metadata.contentType?.trim().toLowerCase() ?? "";
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw new Error("Quarantined media is not an allowed image type");
  }
  if (
    metadata.contentLength === null ||
    metadata.contentLength < 1 ||
    metadata.contentLength > MAX_UPLOAD_BYTES
  ) {
    throw new Error("Quarantined media size is outside the upload limit");
  }
  if (expectedContentType && contentType !== expectedContentType.trim().toLowerCase()) {
    throw new Error("Quarantined media content type does not match its metadata");
  }
  if (
    expectedByteSize !== undefined &&
    expectedByteSize !== null &&
    metadata.contentLength !== expectedByteSize
  ) {
    throw new Error("Quarantined media size does not match its metadata");
  }
}

/** R2 media storage with explicit quarantine/public separation and validated tenant paths. */
export class R2MediaStorage implements CommerceMediaStorage {
  constructor(
    private readonly options: {
      publicBucket: string;
      quarantineBucket: string;
    } & R2MediaStorageCallbacks,
  ) {
    if (!options.publicBucket || !options.quarantineBucket) {
      throw new Error("R2 media buckets are required");
    }
    if (options.publicBucket === options.quarantineBucket) {
      throw new Error("Quarantine and public media buckets must be distinct");
    }
  }

  get publicBucket(): string {
    return this.options.publicBucket;
  }

  get quarantineBucket(): string {
    return this.options.quarantineBucket;
  }

  async createQuarantineUpload(request: {
    authorisedTenantId: string;
    objectKey: string;
    contentType: string;
    byteSize: number;
    checksumSha256: string;
    expiresInSeconds?: number;
  }): Promise<MediaUploadIntent> {
    const parameters = buildR2PutParameters(this.options.quarantineBucket, request);
    if (!isQuarantineObjectKey(request.authorisedTenantId, request.objectKey)) {
      throw new Error("Media upload must stay inside the tenant quarantine prefix");
    }
    const url = await this.options.presignPut(this.options.quarantineBucket, parameters);
    return {
      url,
      method: "PUT",
      headers: { "content-type": parameters.contentType },
      expiresInSeconds: parameters.expiresInSeconds,
      bucket: this.options.quarantineBucket,
      objectKey: parameters.key,
    };
  }

  async createQuarantineDownload(request: {
    authorisedTenantId: string;
    objectKey: string;
    expiresInSeconds?: number;
  }): Promise<{ url: string; expiresInSeconds: number; bucket: string; objectKey: string }> {
    if (!isQuarantineObjectKey(request.authorisedTenantId, request.objectKey)) {
      throw new Error("Media preview must stay inside the tenant quarantine prefix");
    }
    const parameters = buildR2GetParameters(this.options.quarantineBucket, request);
    const url = await this.options.presignGet(this.options.quarantineBucket, parameters);
    return {
      url,
      expiresInSeconds: parameters.expiresInSeconds,
      bucket: this.options.quarantineBucket,
      objectKey: parameters.key,
    };
  }

  async publishObject(request: {
    authorisedTenantId: string;
    sourceBucket: string;
    sourceKey: string;
    publicPath: string;
    expectedContentType?: string;
    expectedByteSize?: number | null;
  }): Promise<{ bucket: string; objectKey: string }> {
    if (!TENANT_ID.test(request.authorisedTenantId)) {
      throw new Error("Media publication requires a tenant UUID");
    }
    if (request.sourceBucket !== this.options.quarantineBucket) {
      throw new Error("Media publication source must be the quarantine bucket");
    }
    if (!isQuarantineObjectKey(request.authorisedTenantId, request.sourceKey)) {
      throw new Error("Media publication source is outside the tenant quarantine prefix");
    }
    if (!isManagedPublicPath(request.publicPath)) {
      throw new Error("Media publication target path is not valid");
    }
    const destinationKey = publicObjectKey(request.authorisedTenantId, request.publicPath);
    if (
      request.sourceKey !==
      `${quarantinePrefix(request.authorisedTenantId)}${request.publicPath.slice("commerce/".length)}`
    ) {
      throw new Error("Media publication source and target do not match");
    }
    const source = await this.options.headObject({
      bucket: this.options.quarantineBucket,
      key: request.sourceKey,
    });
    validateImageMetadata(source, request.expectedContentType, request.expectedByteSize);
    await this.options.copyObject({
      sourceBucket: this.options.quarantineBucket,
      sourceKey: request.sourceKey,
      destinationBucket: this.options.publicBucket,
      destinationKey,
    });
    try {
      await this.options.headObject({ bucket: this.options.publicBucket, key: destinationKey });
    } catch {
      try {
        await this.options.deleteObject({ bucket: this.options.publicBucket, key: destinationKey });
      } catch {
        // The original publication failure is reported; cleanup is retried by operators.
      }
      throw new Error("Published media could not be verified");
    }
    return { bucket: this.options.publicBucket, objectKey: destinationKey };
  }

  async deleteQuarantineObject(request: {
    authorisedTenantId: string;
    objectKey: string;
  }): Promise<void> {
    if (!isQuarantineObjectKey(request.authorisedTenantId, request.objectKey)) {
      throw new Error("Media cleanup must stay inside the tenant quarantine prefix");
    }
    await this.options.deleteObject({
      bucket: this.options.quarantineBucket,
      key: request.objectKey,
    });
  }

  async deletePublicObject(request: {
    authorisedTenantId: string;
    publicPath: string;
  }): Promise<void> {
    if (!isManagedPublicPath(request.publicPath)) {
      throw new Error("Media withdrawal target path is not valid");
    }
    const objectKey = publicObjectKey(request.authorisedTenantId, request.publicPath);
    await this.options.deleteObject({ bucket: this.options.publicBucket, key: objectKey });
  }

  async quarantineLegacyPublicObject(request: {
    authorisedTenantId: string;
    publicPath: string;
    expectedContentType?: string;
    expectedByteSize?: number | null;
  }): Promise<{
    bucket: string;
    objectKey: string;
    outcome: "moved" | "already_quarantined";
  }> {
    if (!TENANT_ID.test(request.authorisedTenantId)) {
      throw new Error("Media remediation requires a tenant UUID");
    }
    if (!isManagedPublicPath(request.publicPath)) {
      throw new Error("Legacy media target path is not valid");
    }
    const sourceKey = publicObjectKey(request.authorisedTenantId, request.publicPath);
    const destinationKey = `${quarantinePrefix(request.authorisedTenantId)}${request.publicPath.slice("commerce/".length)}`;
    let sourceExists = true;
    try {
      const source = await this.options.headObject({
        bucket: this.options.publicBucket,
        key: sourceKey,
      });
      validateImageMetadata(source, request.expectedContentType, request.expectedByteSize);
    } catch {
      sourceExists = false;
    }
    if (!sourceExists) {
      try {
        const existing = await this.options.headObject({
          bucket: this.options.quarantineBucket,
          key: destinationKey,
        });
        validateImageMetadata(existing, request.expectedContentType, request.expectedByteSize);
        return {
          bucket: this.options.quarantineBucket,
          objectKey: destinationKey,
          outcome: "already_quarantined",
        };
      } catch {
        throw new MediaObjectMissingError();
      }
    }
    await this.options.copyObject({
      sourceBucket: this.options.publicBucket,
      sourceKey,
      destinationBucket: this.options.quarantineBucket,
      destinationKey,
    });
    try {
      const destination = await this.options.headObject({
        bucket: this.options.quarantineBucket,
        key: destinationKey,
      });
      validateImageMetadata(destination, request.expectedContentType, request.expectedByteSize);
    } catch {
      throw new Error("Legacy media could not be moved to quarantine");
    }
    try {
      await this.options.deleteObject({ bucket: this.options.publicBucket, key: sourceKey });
    } catch {
      throw new Error("Legacy public media copy could not be removed after quarantine copy");
    }
    return {
      bucket: this.options.quarantineBucket,
      objectKey: destinationKey,
      outcome: "moved",
    };
  }

  async listObjects(request: {
    bucket: "public" | "quarantine";
    prefix?: string;
    maxObjects?: number;
  }): Promise<{ objects: MediaBucketObject[]; truncated: boolean }> {
    if (!this.options.listObjects) {
      throw new Error("R2 media listing is not configured");
    }
    const bucket =
      request.bucket === "public" ? this.options.publicBucket : this.options.quarantineBucket;
    const maxObjects = Math.min(10_000, Math.max(1, request.maxObjects ?? 2_000));
    const objects: MediaBucketObject[] = [];
    let continuationToken: string | undefined;
    let truncated = false;
    do {
      const page = await this.options.listObjects({
        bucket,
        prefix: request.prefix,
        continuationToken,
      });
      for (const object of page.objects) {
        if (objects.length >= maxObjects) {
          truncated = true;
          break;
        }
        objects.push(object);
      }
      continuationToken = page.nextContinuationToken;
      if (truncated) break;
      if (continuationToken && objects.length >= maxObjects) {
        truncated = true;
        break;
      }
    } while (continuationToken);
    return { objects, truncated: truncated || Boolean(continuationToken) };
  }
}

export function createR2MediaStorageFromEnv(env: {
  [key: string]: string | undefined;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
  COMMERCE_MEDIA_QUARANTINE_BUCKET?: string;
  COMMERCE_PUBLIC_MEDIA_BUCKET?: string;
}): R2MediaStorage | { ok: false; reason: "not_configured" } {
  const configuration = readCommerceMediaStorageConfiguration(env);
  if (!configuration.ok) return configuration;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${configuration.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: configuration.accessKeyId,
      secretAccessKey: configuration.secretAccessKey,
    },
  });
  const mappedError = (message: string) => {
    const error = new Error(message);
    error.name = "R2MediaStorageError";
    return error;
  };
  return new R2MediaStorage({
    publicBucket: configuration.publicBucket,
    quarantineBucket: configuration.quarantineBucket,
    presignPut: async (bucket, parameters) => {
      try {
        return await getSignedUrl(
          client,
          new PutObjectCommand({
            Bucket: bucket,
            Key: parameters.key,
            ContentType: parameters.contentType,
            ContentLength: parameters.contentLength,
            ChecksumSHA256: parameters.checksumSha256,
            Metadata: parameters.metadata,
          }),
          { expiresIn: parameters.expiresInSeconds },
        );
      } catch {
        throw mappedError("R2 media upload signing failed");
      }
    },
    presignGet: async (bucket, parameters) => {
      try {
        return await getSignedUrl(
          client,
          new GetObjectCommand({ Bucket: bucket, Key: parameters.key }),
          { expiresIn: parameters.expiresInSeconds },
        );
      } catch {
        throw mappedError("R2 media preview signing failed");
      }
    },
    headObject: async ({ bucket, key }) => {
      try {
        const result = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return {
          contentType: result.ContentType ?? null,
          contentLength: typeof result.ContentLength === "number" ? result.ContentLength : null,
        };
      } catch {
        throw mappedError("R2 media object is unavailable");
      }
    },
    copyObject: async ({ sourceBucket, sourceKey, destinationBucket, destinationKey }) => {
      try {
        await client.send(
          new CopyObjectCommand({
            Bucket: destinationBucket,
            Key: destinationKey,
            CopySource: `${sourceBucket}/${sourceKey}`,
          }),
        );
      } catch {
        throw mappedError("R2 media publication failed");
      }
    },
    deleteObject: async ({ bucket, key }) => {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch {
        throw mappedError("R2 media cleanup failed");
      }
    },
    listObjects: async ({ bucket, prefix, continuationToken }) => {
      try {
        const result = await client.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          }),
        );
        return {
          objects: (result.Contents ?? [])
            .filter((object) => typeof object.Key === "string" && object.Key.length > 0)
            .map((object) => ({
              key: object.Key as string,
              size: typeof object.Size === "number" ? object.Size : null,
              lastModified:
                object.LastModified instanceof Date ? object.LastModified.toISOString() : null,
            })),
          nextContinuationToken:
            result.IsTruncated && result.NextContinuationToken
              ? result.NextContinuationToken
              : undefined,
        };
      } catch {
        throw mappedError("R2 media listing failed");
      }
    },
  });
}

export const MEDIA_PRESIGN_MAX_SECONDS = MAX_PRESIGN_SECONDS;
