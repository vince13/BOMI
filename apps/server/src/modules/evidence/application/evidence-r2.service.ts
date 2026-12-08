import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { ApiException } from "../../../api/api-exception";
import {
  createR2ObjectStorageFromEnv,
} from "../../../infrastructure/storage/create-r2-storage";
import { R2ObjectStorage } from "../../../infrastructure/storage/r2-object-storage";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-request-runner";
import {
  requirePermission,
  type PermissionScopeType,
} from "../../organisation/application/require-permission";

function requireR2Storage(
  value: R2ObjectStorage | { ok: false; reason: "not_configured" },
): R2ObjectStorage {
  if (value instanceof R2ObjectStorage) {
    return value;
  }
  throw new ApiException(
    503,
    "r2_not_configured",
    "Evidence byte storage is not configured on this environment.",
  );
}

@Injectable()
export class EvidenceR2Service {
  storageStatus(): { r2Configured: boolean; uploadSupported: boolean } {
    const configured = createR2ObjectStorageFromEnv({
      R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
      R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
      R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
      R2_BUCKET: process.env.R2_BUCKET,
    }) instanceof R2ObjectStorage;
    return { r2Configured: configured, uploadSupported: configured };
  }

  async createUploadIntent(
    client: SessionQueryClient,
    input: {
      scopeType: PermissionScopeType;
      scopeId: string;
      fileName: string;
      contentType: string;
      byteSize: number;
      checksumSha256: string;
    },
  ) {
    await requirePermission(client, {
      table: "evidence_permission_grants",
      permissionCode: "evidence.capture",
      scopeType: input.scopeType,
      scopeId: input.scopeId,
    });
    const storage = requireR2Storage(
      createR2ObjectStorageFromEnv({
        R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
        R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
        R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
        R2_BUCKET: process.env.R2_BUCKET,
      }),
    );
    const tenant = await client.query<{ id: string }>(
      "SELECT bomi.current_tenant_id()::text AS id",
    );
    const tenantId = tenant.rows[0]?.id;
    if (!tenantId) {
      throw new ApiException(503, "tenant_context_missing", "Tenant context is not available.");
    }
    const objectKey = `${tenantId}/evidence/${randomUUID()}/${input.fileName}`;
    const intent = await storage.createUploadIntent({
      authorisedTenantId: tenantId,
      objectKey,
      contentType: input.contentType,
      byteSize: input.byteSize,
      checksumSha256: input.checksumSha256,
    });
    return {
      bucket: intent.bucket,
      objectKey: intent.objectKey,
      uploadUrl: intent.url,
      method: intent.method,
      headers: intent.headers,
      expiresInSeconds: intent.expiresInSeconds,
    };
  }

  async createDownloadIntent(
    client: SessionQueryClient,
    evidenceObjectId: string,
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const row = await client.query<{
      object_key: string;
      scope_type: PermissionScopeType;
      scope_id: string;
    }>(
      "SELECT object_key, scope_type, scope_id FROM evidence_objects WHERE id = $1::uuid",
      [evidenceObjectId],
    );
    const object = row.rows[0];
    if (!object) {
      throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
    }
    await requirePermission(client, {
      table: "evidence_permission_grants",
      permissionCode: "evidence.read",
      scopeType: object.scope_type,
      scopeId: object.scope_id,
    });
    const storage = requireR2Storage(
      createR2ObjectStorageFromEnv({
        R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
        R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
        R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
        R2_BUCKET: process.env.R2_BUCKET,
      }),
    );
    const tenant = await client.query<{ id: string }>(
      "SELECT bomi.current_tenant_id()::text AS id",
    );
    const tenantId = tenant.rows[0]?.id ?? "";
    const download = await storage.createDownloadIntent({
      authorisedTenantId: tenantId,
      objectKey: object.object_key,
    });
    return { url: download.url, expiresInSeconds: download.expiresInSeconds };
  }
}