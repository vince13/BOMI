import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  assertEvidenceObjectReadable,
  getEvidenceObjectForActor,
} from "./evidence-access";

const objectId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const scope = {
  scope_type: "business" as const,
  scope_id: "c2222222-2222-4222-8222-222222222222",
};

function clientWithGrants(allowed: boolean): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown>>(sql: string) {
      if (sql.includes("FROM evidence_objects") && sql.includes("scope_type")) {
        return { rows: allowed ? [scope as unknown as Row] : ([] as Row[]) };
      }
      if (sql.includes("scope_within_operating_business")) {
        return { rows: [{ ok: true }] as unknown as Row[] };
      }
      if (sql.includes("bomi.operating_business_id")) {
        return { rows: [{ id: null }] as unknown as Row[] };
      }
      if (sql.includes("AS allowed")) {
        return { rows: [{ allowed }] as unknown as Row[] };
      }
      return { rows: [] as Row[] };
    },
  };
}

describe("evidence access", () => {
  it("denies when the evidence row is not visible", async () => {
    await expect(assertEvidenceObjectReadable(clientWithGrants(false), objectId)).rejects.toBeInstanceOf(
      ApiException,
    );
  });

  it("returns scope when permission is granted at the evidence node", async () => {
    await expect(assertEvidenceObjectReadable(clientWithGrants(true), objectId)).resolves.toEqual({
      scopeType: scope.scope_type,
      scopeId: scope.scope_id,
    });
  });

  it("loads a row for the actor after permission checks", async () => {
    const row = {
      id: objectId,
      tenant_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      storage_provider: "r2",
      bucket: "bomi-evidence-dev",
      object_key: "key",
      checksum_sha256: "abc",
      byte_size: 10,
      content_type: "application/pdf",
      created_by: null,
      created_at: new Date(),
      scope_type: scope.scope_type,
      scope_id: scope.scope_id,
    };
    const client: SessionQueryClient = {
      async query<Row extends Record<string, unknown>>(sql: string) {
        if (sql.includes("SELECT scope_type, scope_id")) {
          return { rows: [scope as unknown as Row] };
        }
        if (sql.includes("SELECT id, tenant_id")) {
          return { rows: [row as unknown as Row] };
        }
        return clientWithGrants(true).query(sql);
      },
    };
    await expect(getEvidenceObjectForActor(client, objectId)).resolves.toMatchObject({ id: objectId });
  });
});