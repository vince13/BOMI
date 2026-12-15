import { randomUUID } from "node:crypto";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  createR2MediaStorageFromEnv,
  quarantinePrefix,
  type CommerceMediaStorage,
} from "../../../infrastructure/storage/r2-media-storage";
import type { CommerceMediaUploadIntentInput } from "@bomi/validation";
import { currentTenantId, requireCommercePermission } from "./commerce-common";
import { normalizeMediaContentType } from "./media-url";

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
  storageOverride?: CommerceMediaStorage,
) {
  await requireCommercePermission(client, "commerce.media.write", input.businessId);
  if (!normalizeMediaContentType(input.contentType)) {
    throw new ApiException(400, "validation_failed", "Media content type is not supported.");
  }
  const tenantId = await currentTenantId(client);
  const storage = storageOverride ?? createR2MediaStorageFromEnv(process.env);
  if ("ok" in storage) {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Product-media quarantine and public publication storage are not configured.",
    );
  }
  const extension = extensionFor(input.contentType);
  const keyId = randomUUID();
  const objectKey = `${quarantinePrefix(tenantId)}${keyId}${extension}`;
  const publicPath = `commerce/${keyId}${extension}`;
  try {
    const upload = await storage.createQuarantineUpload({
      authorisedTenantId: tenantId,
      objectKey,
      contentType: input.contentType,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256,
      expiresInSeconds: 300,
    });
    return {
      upload,
      metadata: {
        bucket: storage.quarantineBucket,
        objectKey,
        publicPath,
        contentType: input.contentType,
        byteSize: input.byteSize,
        checksumSha256: input.checksumSha256,
        quarantine: true,
        approvalRequired: true,
      },
    };
  } catch {
    throw new ApiException(
      503,
      "public_media_not_configured",
      "Product-media upload could not be prepared.",
    );
  }
}
