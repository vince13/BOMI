import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  R2ObjectStorage,
  readR2Configuration,
  type R2GetParameters,
  type R2PutParameters,
} from "./r2-object-storage";

/**
 * Server-only factory. The AWS SDK here talks to the R2 S3-compatible endpoint.
 * It does not create or require an AWS account.
 */
export function createR2ObjectStorageFromEnv(env: {
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
}): R2ObjectStorage | { ok: false; reason: "not_configured" } {
  const configuration = readR2Configuration(env);
  if (!configuration.ok) {
    return configuration;
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${configuration.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: configuration.accessKeyId,
      secretAccessKey: configuration.secretAccessKey,
    },
  });
  return new R2ObjectStorage({
    bucket: configuration.bucket,
    presignPut: async (parameters: R2PutParameters) => {
      try {
        return await getSignedUrl(
          client,
          new PutObjectCommand({
            Bucket: parameters.bucket,
            Key: parameters.key,
            ContentType: parameters.contentType,
            ContentLength: parameters.contentLength,
            ChecksumSHA256: parameters.checksumSha256,
            Metadata: parameters.metadata,
          }),
          { expiresIn: parameters.expiresInSeconds },
        );
      } catch {
        throw new Error("R2 presign put failed");
      }
    },
    presignGet: async (parameters: R2GetParameters) => {
      try {
        return await getSignedUrl(
          client,
          new GetObjectCommand({
            Bucket: parameters.bucket,
            Key: parameters.key,
          }),
          { expiresIn: parameters.expiresInSeconds },
        );
      } catch {
        throw new Error("R2 presign get failed");
      }
    },
  });
}
