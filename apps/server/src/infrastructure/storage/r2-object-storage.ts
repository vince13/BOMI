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
const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_SEGMENT = /^[A-Za-z0-9._-]+$/;

export interface UploadIntentRequest {
  /** Tenant already accepted by the authorisation decision. A key prefix is not this decision. */
  authorisedTenantId: string;
  objectKey: string;
  contentType: string;
  byteSize: number;
  checksumSha256: string;
  expiresInSeconds?: number;
}

/**
 * Builds a private R2 put for an already authorised tenant.
 * A tenant prefix is a path constraint, not an authorisation decision.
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
  assertTenantObjectKey(request.authorisedTenantId, request.objectKey);
  return {
    bucket,
    key: request.objectKey,
    contentType: request.contentType,
    contentLength: request.byteSize,
    checksumSha256: request.checksumSha256,
    metadata: { tenant_id: request.authorisedTenantId },
    expiresInSeconds,
  };
}

function assertTenantObjectKey(tenantId: string, objectKey: string): void {
  if (!TENANT_ID.test(tenantId)) {
    throw new Error("Object key requires a tenant UUID");
  }
  if (objectKey.includes("..") || objectKey.includes("\\") || objectKey.includes("%")) {
    throw new Error("Object key is not a safe relative path");
  }
  const segments = objectKey.split("/");
  if (segments.length < 2 || segments[0] !== tenantId) {
    throw new Error("Object key must stay inside the authorised tenant prefix");
  }
  if (segments.slice(1).some((segment) => !KEY_SEGMENT.test(segment))) {
    throw new Error("Object key is not a safe relative path");
  }
}

export interface R2GetParameters {
  bucket: string;
  key: string;
  expiresInSeconds: number;
}

/** Builds a private read for an object the caller is already allowed to see. */
export function buildR2GetParameters(
  bucket: string,
  request: { authorisedTenantId: string; objectKey: string; expiresInSeconds?: number },
): R2GetParameters {
  if (!bucket.trim()) {
    throw new Error("R2 bucket is required");
  }
  const expiresInSeconds = request.expiresInSeconds ?? 300;
  if (expiresInSeconds < 1 || expiresInSeconds > MAX_PRESIGN_SECONDS) {
    throw new Error("Presign expiry must be between 1 and 900 seconds");
  }
  assertTenantObjectKey(request.authorisedTenantId, request.objectKey);
  return { bucket, key: request.objectKey, expiresInSeconds };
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
      presignPut: (parameters: R2PutParameters) => Promise<string>;
      presignGet: (parameters: R2GetParameters) => Promise<string>;
    },
  ) {}

  async createUploadIntent(request: UploadIntentRequest): Promise<UploadIntent> {
    const parameters = buildR2PutParameters(this.options.bucket, request);
    const url = await this.options.presignPut(parameters);
    return {
      url,
      method: "PUT",
      headers: {
        // R2 presigned PUT: only Content-Type may be sent; client checksum/metadata
        // headers break signature validation even when those fields are in the sign command.
        "content-type": parameters.contentType,
      },
      expiresInSeconds: parameters.expiresInSeconds,
      bucket: parameters.bucket,
      objectKey: parameters.key,
    };
  }

  async createDownloadIntent(request: {
    authorisedTenantId: string;
    objectKey: string;
    expiresInSeconds?: number;
  }): Promise<{ url: string; expiresInSeconds: number; bucket: string; objectKey: string }> {
    const parameters = buildR2GetParameters(this.options.bucket, request);
    const url = await this.options.presignGet(parameters);
    return {
      url,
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
