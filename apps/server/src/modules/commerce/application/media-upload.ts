import { randomUUID } from "node:crypto";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { createR2ObjectStorageFromEnv } from "../../../infrastructure/storage/create-r2-storage";
import { R2ObjectStorage } from "../../../infrastructure/storage/r2-object-storage";
import type { CommerceMediaUploadIntentInput } from "@bomi/validation";
import { currentTenantId, requireCommercePermission } from "./commerce-common";

function extensionFor(contentType: string): string {
  if (contentType === "image/png") return ".png";
  if (contentType === "image/webp") return ".webp";
  if (contentType === "image/gif") return ".gif";
  if (contentType === "image/avif") return ".avif";
  return ".jpg";
}

export async function createCommerceMediaUploadIntent(
  client: SessionQueryClient,
  input: CommerceMediaUploadIntentInput,
) {
  await requireCommercePermission(client, "commerce.media.write", input.businessId);
  const tenantId = await currentTenantId(client);
  const publicBucket = process.env.COMMERCE_PUBLIC_MEDIA_BUCKET?.trim();
  const evidenceBucket = process.env.R2_BUCKET?.trim();
  if (!publicBucket || (evidenceBucket && publicBucket === evidenceBucket)) {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Public product-media storage is not configured. Private evidence storage cannot be used.",
    );
  }
  const storage = createR2ObjectStorageFromEnv({
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET: publicBucket,
  });
  if (!(storage instanceof R2ObjectStorage)) {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Public product-media storage is not configured.",
    );
  }
  const extension = extensionFor(input.contentType);
  const keyId = randomUUID();
  const objectKey = `${tenantId}/commerce/${keyId}${extension}`;
  const publicPath = `commerce/${keyId}${extension}`;
  try {
    const intent = await storage.createUploadIntent({
      authorisedTenantId: tenantId,
      objectKey,
      contentType: input.contentType,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256,
      expiresInSeconds: 300,
    });
    return {
      upload: intent,
      metadata: {
        bucket: publicBucket,
        objectKey,
        publicPath,
        contentType: input.contentType,
        byteSize: input.byteSize,
        checksumSha256: input.checksumSha256,
      },
    };
  } catch {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Public product-media upload could not be prepared.",
    );
  }
}
