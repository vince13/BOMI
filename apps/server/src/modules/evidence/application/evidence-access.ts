import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { operatingBusinessListSql } from "../../organisation/application/operating-business-list-filter";
import {
  requirePermission,
  type PermissionScopeType,
} from "../../organisation/application/require-permission";

export type EvidenceObjectScope = {
  scopeType: PermissionScopeType;
  scopeId: string;
};

export async function assertEvidenceObjectReadable(
  client: SessionQueryClient,
  objectId: string,
): Promise<EvidenceObjectScope> {
  const row = await client.query<{ scope_type: PermissionScopeType; scope_id: string }>(
    `SELECT scope_type, scope_id
       FROM evidence_objects
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [objectId],
  );
  const node = row.rows[0];
  if (!node) {
    throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
  }
  await requirePermission(client, {
    table: "evidence_permission_grants",
    permissionCode: "evidence.read",
    scopeType: node.scope_type,
    scopeId: node.scope_id,
  });
  return { scopeType: node.scope_type, scopeId: node.scope_id };
}

const EVIDENCE_LIST_COLUMNS = `id, tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, created_by, created_at, scope_type, scope_id`;

export async function listEvidenceObjectsForActor(client: SessionQueryClient) {
  const params: unknown[] = [];
  const scopeFilter = await operatingBusinessListSql(client, params, {
    typeColumn: "scope_type",
    idColumn: "scope_id",
  });
  const where = [
    "tenant_id = bomi.current_tenant_id()",
    `EXISTS (
       SELECT 1
         FROM evidence_permission_grants AS g
         JOIN permissions AS p ON p.id = g.permission_id
        WHERE g.tenant_id = evidence_objects.tenant_id
          AND g.actor_user_account_id = bomi.current_user_account_id()
          AND g.status = 'active'
          AND p.code = 'evidence.read'
          AND g.scope_type = evidence_objects.scope_type
          AND g.scope_id = evidence_objects.scope_id
     )`,
  ];
  if (scopeFilter) {
    where.push(scopeFilter);
  }
  const result = await client.query(
    `SELECT ${EVIDENCE_LIST_COLUMNS}
       FROM evidence_objects
      WHERE ${where.join(" AND ")}
      ORDER BY created_at, id`,
    params,
  );
  return result.rows;
}

export async function getEvidenceObjectForActor(client: SessionQueryClient, objectId: string) {
  await assertEvidenceObjectReadable(client, objectId);
  const result = await client.query(
    `SELECT ${EVIDENCE_LIST_COLUMNS}
       FROM evidence_objects
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [objectId],
  );
  if (!result.rows[0]) {
    throw new ApiException(403, "evidence_access_not_granted", "Permission is not granted.");
  }
  return result.rows[0];
}