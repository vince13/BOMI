export interface R2PutParameters {
  bucket: string;
  key: string;
  contentType: string;
  contentLength: number;
  checksumSha256: string;
  metadata: { tenant_id: string };
  expiresInSeconds: number;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_PRESIGN_SECONDS = 900;

export interface UploadIntentRequest {
  tenantId: string;
  objectKey: string;
  contentType: string;
  byteSize: number;
  checksumSha256: string;
  expiresInSeconds?: number;
}

/**
 * Builds a private R2 put. The caller must already have authorised the tenant.
 * Object keys are tenant-prefixed so a signed URL cannot be aimed at another tenant's path.
 */
export function buildR2PutParameters(
  bucket: string,
  request: UploadIntentRequest,
): R2PutParameters {
  if (!bucket.trim()) {
    throw new Error("R2 bucket is required");
  }
  const expiresInSeconds = request.expiresInSeconds ?? 300;
  if (expiresInSeconds < 1 || expiresInSeconds > MAX_PRESIGN_SECONDS) {
    throw new Error("Presign expiry must be between 1 and 900 seconds");
  }
  if (
    !Number.isInteger(request.byteSize) ||
    request.byteSize < 1 ||
    request.byteSize > MAX_UPLOAD_BYTES
  ) {
    throw new Error("Object size is outside the foundation upload limit");
  }
  if (!request.objectKey.startsWith(`${request.tenantId}/`)) {
    throw new Error("Object key must stay inside the authorised tenant prefix");
  }
  if (request.objectKey.includes("..") || request.objectKey.startsWith("/")) {
    throw new Error("Object key is not a safe relative path");
  }
  return {
    bucket,
    key: request.objectKey,
    contentType: request.contentType,
    contentLength: request.byteSize,
    checksumSha256: request.checksumSha256,
    metadata: { tenant_id: request.tenantId },
    expiresInSeconds,
  };
}

export interface UploadIntent {
  url: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresInSeconds: number;
  bucket: string;
  objectKey: string;
}

export class R2ObjectStorage {
  constructor(
    private readonly options: {
      bucket: string;
      presign: (parameters: R2PutParameters) => Promise<string>;
    },
  ) {}

  async createUploadIntent(request: UploadIntentRequest): Promise<UploadIntent> {
    const parameters = buildR2PutParameters(this.options.bucket, request);
    const url = await this.options.presign(parameters);
    return {
      url,
      method: "PUT",
      headers: {
        "content-type": parameters.contentType,
        "x-amz-meta-tenant_id": parameters.metadata.tenant_id,
      },
      expiresInSeconds: parameters.expiresInSeconds,
      bucket: parameters.bucket,
      objectKey: parameters.key,
    };
  }
}

export type R2ConfigurationResult =
  | { ok: true; accountId: string; bucket: string; accessKeyId: string; secretAccessKey: string }
  | { ok: false; reason: "not_configured" };

/** Reads server environment only. Missing credentials fail closed and do not invent a public bucket. */
export function readR2Configuration(env: {
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET?: string;
}): R2ConfigurationResult {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return { ok: false, reason: "not_configured" };
  }
  return { ok: true, accountId, bucket, accessKeyId, secretAccessKey };
}
