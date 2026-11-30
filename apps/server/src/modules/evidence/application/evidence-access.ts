import type { EvidenceAccessFailure, EvidenceAnnotationRequest, EvidenceCaptureRequest } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  buildR2GetParameters,
  buildR2PutParameters,
  type R2GetParameters,
  type R2PutParameters,
} from "../../../infrastructure/storage/r2-object-storage";

interface StoredOriginal {
  id: string;
  tenant_id: string;
  object_key: string;
  checksum_sha256: string;
  byte_size: number | string;
  content_type: string;
}

function isAccessDenial(error: unknown): boolean {
  const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
  return code === "42501" || code === "23514";
}

/**
 * Registers one original, then builds an upload only from the stored row.
 * The database trigger checks the session actor's capture grant. This argument has no actor id.
 */
export async function registerEvidenceOriginal(
  client: SessionQueryClient,
  bucket: string,
  request: EvidenceCaptureRequest,
  presign?: (parameters: R2PutParameters) => Promise<string>,
): Promise<EvidenceAccessFailure | { ok: true; evidenceObjectId?: string; uploadUrl?: string }> {
  try {
    await client.query(
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, scope_type, scope_id)
       SELECT bomi.current_tenant_id(), 'cloudflare_r2', $1, $2, $3, $4, $5, $6, $7::uuid`,
      [bucket, request.objectKey, request.checksumSha256, request.byteSize, request.contentType, request.scopeType, request.scopeId],
    );
    const result = await client.query(
      `SELECT id, tenant_id, object_key, checksum_sha256, byte_size, content_type
       FROM evidence_objects
       WHERE object_key = $1`,
      [request.objectKey],
    );
    const stored = result.rows[0] as unknown as StoredOriginal | undefined;
    if (!stored?.id) {
      return { ok: true };
    }
    if (!presign) {
      return { ok: true, evidenceObjectId: stored.id };
    }
    const parameters = buildR2PutParameters(bucket, {
      authorisedTenantId: stored.tenant_id,
      objectKey: stored.object_key,
      contentType: stored.content_type,
      byteSize: Number(stored.byte_size),
      checksumSha256: stored.checksum_sha256,
    });
    return { ok: true, evidenceObjectId: stored.id, uploadUrl: await presign(parameters) };
  } catch (error) {
    if (isAccessDenial(error)) {
      return { ok: false, reason: "evidence_access_not_granted" };
    }
    throw error;
  }
}

/**
 * Reads one original the session is allowed to see, then builds a download from that row.
 */
export async function openEvidenceOriginal(
  client: SessionQueryClient,
  bucket: string,
  evidenceObjectId: string,
  presign?: (parameters: R2GetParameters) => Promise<string>,
): Promise<EvidenceAccessFailure | { ok: true; objectKey: string; checksumSha256: string | null; downloadUrl?: string }> {
  const result = await client.query(
    `SELECT tenant_id, object_key, checksum_sha256
     FROM evidence_objects
     WHERE id = $1::uuid`,
    [evidenceObjectId],
  );
  const stored = result.rows[0] as unknown as { tenant_id: string; object_key: string; checksum_sha256: string | null } | undefined;
  if (!stored) {
    return { ok: false, reason: "evidence_access_not_granted" };
  }
  if (!presign) {
    return { ok: true, objectKey: stored.object_key, checksumSha256: stored.checksum_sha256 };
  }
  const parameters = buildR2GetParameters(bucket, {
    authorisedTenantId: stored.tenant_id,
    objectKey: stored.object_key,
  });
  return {
    ok: true,
    objectKey: stored.object_key,
    checksumSha256: stored.checksum_sha256,
    downloadUrl: await presign(parameters),
  };
}

/**
 * Adds a note to an original. The database checks the annotation grant and does not change the original.
 */
export async function annotateEvidence(
  client: SessionQueryClient,
  request: EvidenceAnnotationRequest,
): Promise<EvidenceAccessFailure | { ok: true }> {
  try {
    await client.query(
      `INSERT INTO evidence_annotations (tenant_id, evidence_object_id, note)
       SELECT bomi.current_tenant_id(), $1::uuid, $2`,
      [request.evidenceObjectId, request.note],
    );
    return { ok: true };
  } catch (error) {
    if (isAccessDenial(error)) {
      return { ok: false, reason: "evidence_access_not_granted" };
    }
    throw error;
  }
}
