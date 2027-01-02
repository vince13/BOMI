import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ApiException } from "../../../api/api-exception";
import { readR2Configuration } from "../../../infrastructure/storage/r2-object-storage";

const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;
const LOCAL_BUCKET = "local-private-disposable";

export function momentsLocalObjectDir(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const dir = process.env.BOMI_MOMENTS_LOCAL_OBJECT_DIR?.trim() ?? "";
  return dir || null;
}

export function momentsBucketConfiguration(): {
  bucket: string;
  local: boolean;
  configured: boolean;
} {
  const local = momentsLocalObjectDir();
  if (local) {
    return { bucket: LOCAL_BUCKET, local: true, configured: true };
  }
  const dedicated = process.env.MOMENTS_R2_BUCKET?.trim() ?? "";
  const evidence = process.env.R2_BUCKET?.trim() ?? "";
  const publicMedia = process.env.COMMERCE_PUBLIC_MEDIA_BUCKET?.trim() ?? "";
  const bucket = dedicated || evidence;
  const privateBucket =
    Boolean(bucket) && bucket !== "public" && (!publicMedia || bucket !== publicMedia);
  const configuration = readR2Configuration({
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: bucket,
  });
  return { bucket: privateBucket ? bucket : "", local: false, configured: configuration.ok && privateBucket };
}

export function assertMomentsObjectKey(tenantId: string, objectKey: string): void {
  if (!TENANT_ID.test(tenantId)) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  if (
    !objectKey.startsWith(`${tenantId}/moments/`) ||
    objectKey.includes("..") ||
    objectKey.includes("\\") ||
    objectKey.includes("%")
  ) {
    throw new ApiException(400, "validation_failed", "Object key is not a moments media object.");
  }
  const segments = objectKey.split("/");
  if (segments.length < 5 || segments.some((segment) => !SAFE_SEGMENT.test(segment))) {
    throw new ApiException(400, "validation_failed", "Object key is not a moments media object.");
  }
}

function localPathFor(objectKey: string): string {
  const root = momentsLocalObjectDir();
  if (!root) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  if (objectKey.includes("..") || objectKey.includes("\\") || objectKey.startsWith("/")) {
    throw new ApiException(400, "validation_failed", "Object key is not a safe relative path.");
  }
  return path.join(root, objectKey);
}

/** Test/disposable local private object write. Only active when BOMI_MOMENTS_LOCAL_OBJECT_DIR is set locally. */
export async function writeLocalMomentsObject(input: {
  objectKey: string;
  bytes: Buffer;
}): Promise<void> {
  const filePath = localPathFor(input.objectKey);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, input.bytes);
}

function requireR2Client(): { client: S3Client; bucket: string } {
  const configuration = momentsBucketConfiguration();
  if (!configuration.configured || configuration.local) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  const r2 = readR2Configuration({
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: configuration.bucket,
  });
  if (!r2.ok) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
  });
  return { client, bucket: r2.bucket };
}

function resolveBucket(bucket: string): string {
  const configuration = momentsBucketConfiguration();
  if (!configuration.configured) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  if (configuration.local) {
    if (bucket !== LOCAL_BUCKET) {
      throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
    }
    return LOCAL_BUCKET;
  }
  if (bucket !== configuration.bucket) {
    throw new ApiException(400, "validation_failed", "Media storage bucket is not authorised.");
  }
  return configuration.bucket;
}

export interface MomentsUploadIntent {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresInSeconds: number;
  bucket: string;
  objectKey: string;
}

export async function createMomentsUploadIntent(input: {
  tenantId: string;
  objectKey: string;
  contentType: string;
  byteSize: number;
  expiresInSeconds?: number;
}): Promise<MomentsUploadIntent> {
  assertMomentsObjectKey(input.tenantId, input.objectKey);
  const configuration = momentsBucketConfiguration();
  if (!configuration.configured) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  const expiresInSeconds = Math.min(Math.max(input.expiresInSeconds ?? 300, 30), 900);
  if (configuration.local) {
    return {
      url: `local-disposable://${encodeURIComponent(input.objectKey)}`,
      method: "PUT",
      headers: { "content-type": input.contentType },
      expiresInSeconds,
      bucket: LOCAL_BUCKET,
      objectKey: input.objectKey,
    };
  }
  const { client, bucket } = requireR2Client();
  try {
    const url = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: input.objectKey,
        ContentType: input.contentType,
      }),
      { expiresIn: expiresInSeconds },
    );
    return {
      url,
      method: "PUT",
      headers: { "content-type": input.contentType },
      expiresInSeconds,
      bucket,
      objectKey: input.objectKey,
    };
  } catch {
    throw new ApiException(503, "moments_storage_unavailable", "The upload could not be prepared.");
  }
}

export async function getMomentsObjectMetadata(input: {
  bucket: string;
  objectKey: string;
  tenantId: string;
}): Promise<{ contentType: string | null; contentLength: number }> {
  assertMomentsObjectKey(input.tenantId, input.objectKey);
  const bucket = resolveBucket(input.bucket);
  if (bucket === LOCAL_BUCKET) {
    try {
      const file = await stat(localPathFor(input.objectKey));
      return { contentType: null, contentLength: file.size };
    } catch {
      throw new ApiException(409, "upload_not_received", "The uploaded photo was not received. Please retry.");
    }
  }
  const { client } = requireR2Client();
  try {
    const head = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: input.objectKey }),
    );
    return {
      contentType: head.ContentType ?? null,
      contentLength: Number(head.ContentLength ?? 0),
    };
  } catch {
    throw new ApiException(409, "upload_not_received", "The uploaded photo was not received. Please retry.");
  }
}

export async function getMomentsObjectBytes(input: {
  bucket: string;
  objectKey: string;
  tenantId: string;
}): Promise<Buffer> {
  assertMomentsObjectKey(input.tenantId, input.objectKey);
  const bucket = resolveBucket(input.bucket);
  if (bucket === LOCAL_BUCKET) {
    try {
      return await readFile(localPathFor(input.objectKey));
    } catch {
      throw new ApiException(404, "media_not_found", "Media object was not found.");
    }
  }
  const { client } = requireR2Client();
  try {
    const response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: input.objectKey }),
    );
    if (!response.Body) {
      throw new Error("empty body");
    }
    return Buffer.from(await response.Body.transformToByteArray());
  } catch {
    throw new ApiException(404, "media_not_found", "Media object was not found.");
  }
}

export async function putMomentsDerivative(input: {
  tenantId: string;
  bucket?: string;
  objectKey: string;
  bytes: Buffer;
  contentType: string;
}): Promise<{ bucket: string; objectKey: string }> {
  assertMomentsObjectKey(input.tenantId, input.objectKey);
  const configuration = momentsBucketConfiguration();
  if (!configuration.configured) {
    throw new ApiException(503, "moments_storage_not_configured", "Private moments media storage is not configured.");
  }
  if (configuration.local) {
    await writeLocalMomentsObject({ objectKey: input.objectKey, bytes: input.bytes });
    return { bucket: LOCAL_BUCKET, objectKey: input.objectKey };
  }
  const bucket = resolveBucket(input.bucket ?? configuration.bucket);
  const { client } = requireR2Client();
  try {
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: input.objectKey,
        ContentType: input.contentType,
        Body: input.bytes,
      }),
    );
    return { bucket, objectKey: input.objectKey };
  } catch {
    throw new ApiException(503, "moments_storage_unavailable", "The image derivative could not be stored.");
  }
}

export function momentsDerivativeKey(objectKey: string): string {
  return `${objectKey.replace(/\.[^.]+$/, "")}.thumb.jpg`;
}

export async function deleteMomentsObject(input: {
  bucket: string;
  objectKey: string;
  tenantId: string;
}): Promise<void> {
  assertMomentsObjectKey(input.tenantId, input.objectKey);
  const bucket = resolveBucket(input.bucket);
  if (bucket === LOCAL_BUCKET) {
    try {
      await rm(localPathFor(input.objectKey), { force: true });
    } catch {
      throw new ApiException(503, "moments_storage_unavailable", "The private media object could not be deleted.");
    }
    return;
  }
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const { client } = requireR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: input.objectKey }));
}

export function momentsStorageStatus(): {
  configured: boolean;
  localDisposable: boolean;
  bucketPrivate: boolean;
} {
  const configuration = momentsBucketConfiguration();
  return {
    configured: configuration.configured,
    localDisposable: configuration.local,
    bucketPrivate: configuration.configured && configuration.bucket !== "public",
  };
}
