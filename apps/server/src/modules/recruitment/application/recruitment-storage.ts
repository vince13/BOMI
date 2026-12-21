import { createHash } from "node:crypto";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ApiException } from "../../../api/api-exception";
import { createR2ObjectStorageFromEnv } from "../../../infrastructure/storage/create-r2-storage";
import { R2ObjectStorage, readR2Configuration } from "../../../infrastructure/storage/r2-object-storage";
import {
  createLocalRecruitmentDownload,
  deleteLocalRecruitmentObject,
  localRecruitmentObjectDir,
  putLocalRecruitmentObject,
} from "./recruitment-local-storage";

function r2Env() {
  return {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: process.env.R2_BUCKET,
  };
}

export function recruitmentStorageStatus(): {
  r2Configured: boolean;
  bucketPrivate: boolean;
  localDisposableStore: boolean;
} {
  const configured = createR2ObjectStorageFromEnv(r2Env()) instanceof R2ObjectStorage;
  const bucket = process.env.R2_BUCKET?.trim() ?? "";
  return {
    r2Configured: configured,
    bucketPrivate: configured && bucket !== "public",
    localDisposableStore: Boolean(localRecruitmentObjectDir()),
  };
}

function requireRecruitmentStorage(): R2ObjectStorage {
  const storage = createR2ObjectStorageFromEnv(r2Env());
  if (!(storage instanceof R2ObjectStorage)) {
    throw new ApiException(
      503,
      "r2_not_configured",
      "Private CV storage is not configured on this environment.",
    );
  }
  const bucket = process.env.R2_BUCKET?.trim() ?? "";
  if (!bucket || bucket === "public") {
    throw new ApiException(503, "r2_not_configured", "Private CV storage is not configured on this environment.");
  }
  return storage;
}

export function checksumSha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("base64");
}

export async function putPrivateRecruitmentObject(input: {
  tenantId: string;
  objectKey: string;
  contentType: string;
  bytes: Buffer;
}): Promise<{ bucket: string; objectKey: string }> {
  if (localRecruitmentObjectDir()) {
    await putLocalRecruitmentObject({ objectKey: input.objectKey, bytes: input.bytes });
    return { bucket: "local-private-disposable", objectKey: input.objectKey };
  }
  const storage = requireRecruitmentStorage();
  const intent = await storage.createUploadIntent({
    authorisedTenantId: input.tenantId,
    objectKey: input.objectKey,
    contentType: input.contentType,
    byteSize: input.bytes.length,
    checksumSha256: checksumSha256(input.bytes),
  });
  const response = await fetch(intent.url, {
    method: "PUT",
    headers: intent.headers,
    body: new Uint8Array(input.bytes),
  });
  if (!response.ok) {
    throw new ApiException(503, "cv_store_failed", "The CV could not be stored privately.");
  }
  return { bucket: intent.bucket, objectKey: intent.objectKey };
}

export async function createPrivateRecruitmentDownload(input: {
  tenantId: string;
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<{ url: string; expiresInSeconds: number }> {
  if (localRecruitmentObjectDir()) {
    const baseUrl = process.env.BOMI_API_PUBLIC_URL?.trim() || `http://127.0.0.1:${process.env.PORT ?? "4000"}`;
    return createLocalRecruitmentDownload({
      objectKey: input.objectKey,
      expiresInSeconds: input.expiresInSeconds,
      baseUrl,
    });
  }
  const storage = requireRecruitmentStorage();
  const download = await storage.createDownloadIntent({
    authorisedTenantId: input.tenantId,
    objectKey: input.objectKey,
    expiresInSeconds: input.expiresInSeconds,
  });
  return { url: download.url, expiresInSeconds: download.expiresInSeconds };
}

export async function deletePrivateRecruitmentObject(input: {
  tenantId: string;
  objectKey: string;
}): Promise<void> {
  if (localRecruitmentObjectDir()) {
    await deleteLocalRecruitmentObject(input.objectKey);
    return;
  }
  const configuration = readR2Configuration(r2Env());
  if (!configuration.ok || configuration.bucket === "public") {
    throw new ApiException(503, "r2_not_configured", "Private CV storage is not configured on this environment.");
  }
  if (!input.objectKey.startsWith(`${input.tenantId}/recruitment/`)) {
    throw new ApiException(400, "validation_failed", "Object key is not a recruitment document.");
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${configuration.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: configuration.accessKeyId,
      secretAccessKey: configuration.secretAccessKey,
    },
  });
  await client.send(
    new DeleteObjectCommand({
      Bucket: configuration.bucket,
      Key: input.objectKey,
    }),
  );
}
