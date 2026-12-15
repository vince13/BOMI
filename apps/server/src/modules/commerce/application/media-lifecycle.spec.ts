import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { CommerceMediaStorage } from "../../../infrastructure/storage/r2-media-storage";
import type { CommerceMediaCreateInput } from "@bomi/validation";
import {
  approveMedia,
  cleanupAbandonedMedia,
  cleanupExpiredQuarantineAcrossTenants,
  createMedia,
  previewMedia,
  rejectMedia,
  withdrawMedia,
} from "./media-lifecycle";

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_TENANT = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const OTHER_BUSINESS = "b2000000-0000-4000-8000-000000000001";
const ACTOR = "11111111-1111-4111-8111-111111111111";
const MEDIA_ID = "aa000000-0000-4000-8000-000000000001";
const UUID = "33333333-3333-4333-8333-333333333333";
const QUARANTINE = "bomi-evidence-dev";
const PUBLIC = "bomi-public-media";
const PUBLIC_PATH = `commerce/${UUID}.jpg`;
const QUARANTINE_KEY = `${TENANT}/commerce-quarantine/${UUID}.jpg`;

interface MediaRow {
  id: string;
  tenant_id: string;
  business_id: string;
  bucket: string;
  object_key: string;
  public_path: string;
  content_type: string;
  byte_size: number | string | null;
  alt_text: string | null;
  rights_note: string | null;
  visibility: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

function row(overrides: Partial<MediaRow> = {}): MediaRow {
  return {
    id: MEDIA_ID,
    tenant_id: TENANT,
    business_id: BUSINESS,
    bucket: QUARANTINE,
    object_key: QUARANTINE_KEY,
    public_path: PUBLIC_PATH,
    content_type: "image/jpeg",
    byte_size: 1234,
    alt_text: "Dish",
    rights_note: "Owned",
    visibility: "public",
    status: "pending",
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

function fakeStorage(overrides: Partial<CommerceMediaStorage> = {}) {
  const calls: string[] = [];
  const defaults: CommerceMediaStorage = {
    publicBucket: PUBLIC,
    quarantineBucket: QUARANTINE,
    async createQuarantineUpload() {
      calls.push("upload");
      return {
        url: "https://example.r2/quarantine",
        method: "PUT",
        headers: { "content-type": "image/jpeg" },
        expiresInSeconds: 300,
        bucket: QUARANTINE,
        objectKey: QUARANTINE_KEY,
      };
    },
    async createQuarantineDownload(request) {
      calls.push("preview");
      return {
        url: "https://example.r2/signed-preview",
        expiresInSeconds: request.expiresInSeconds ?? 300,
        bucket: QUARANTINE,
        objectKey: request.objectKey,
      };
    },
    async publishObject(request) {
      calls.push("publish");
      return { bucket: PUBLIC, objectKey: `${request.authorisedTenantId}/${request.publicPath}` };
    },
    async deleteQuarantineObject() {
      calls.push("deleteQuarantine");
    },
    async deletePublicObject() {
      calls.push("deletePublic");
    },
    async quarantineLegacyPublicObject(request) {
      calls.push("quarantineLegacy");
      return {
        bucket: QUARANTINE,
        objectKey: `${request.authorisedTenantId}/commerce-quarantine/legacy.jpg`,
        outcome: "moved",
      };
    },
    async listObjects() {
      return { objects: [], truncated: false };
    },
  };
  return { storage: { ...defaults, ...overrides }, calls };
}

function fakeClient(options: {
  rows?: MediaRow[];
  tenant?: string;
  permissions?: Set<string>;
  failUpdate?: boolean;
  failAudit?: boolean;
  cleanupCandidates?: MediaRow[];
}) {
  const rows = options.rows ?? [];
  const tenant = options.tenant ?? TENANT;
  const permissions = options.permissions ?? new Set(["commerce.media.write"]);
  const audits: Array<{
    action: string;
    objectId: string | null;
    payload: Record<string, unknown>;
  }> = [];
  const updates: Array<{ sql: string; params: readonly unknown[] }> = [];
  const client: SessionQueryClient = {
    async query<Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      params: readonly unknown[] = [],
    ) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      if (normalized.startsWith("SELECT pg_advisory_xact_lock")) {
        return { rows: [] as Row[] };
      }
      if (normalized.includes("current_tenant_id()")) {
        if (normalized.startsWith("SELECT bomi.current_tenant_id()")) {
          return { rows: [{ tenant }] as unknown as Row[] };
        }
      }
      if (normalized.startsWith("SELECT bomi.current_user_account_id()")) {
        return { rows: [{ actor: ACTOR }] as unknown as Row[] };
      }
      if (normalized.includes("FROM commerce_permission_grants")) {
        const code = String(params[0]);
        return { rows: [{ allowed: permissions.has(code) }] as unknown as Row[] };
      }
      if (
        normalized.includes("FROM commerce_media") &&
        normalized.includes("WHERE id = $1::uuid")
      ) {
        const id = String(params[0]);
        const found = rows.filter((item) => item.id === id && item.tenant_id === tenant);
        return { rows: found as unknown as Row[] };
      }
      if (normalized.includes("FROM commerce_media") && normalized.includes("status = 'pending'")) {
        const filtered = (options.cleanupCandidates ?? rows).filter(
          (item) => item.tenant_id === tenant && item.status === "pending",
        );
        return { rows: filtered as unknown as Row[] };
      }
      if (normalized.startsWith("INSERT INTO commerce_media")) {
        const created = row({
          id: MEDIA_ID,
          business_id: String(params[0]),
          bucket: String(params[1]),
          object_key: String(params[2]),
          public_path: String(params[3]),
          content_type: String(params[4]),
          byte_size: params[5] === null ? null : Number(params[5]),
          alt_text: params[6] === null ? null : String(params[6]),
          rights_note: params[7] === null ? null : String(params[7]),
          visibility: String(params[8]),
          status: "pending",
          tenant_id: tenant,
        });
        rows.push(created);
        return { rows: [created] as unknown as Row[] };
      }
      if (normalized.startsWith("UPDATE commerce_media")) {
        updates.push({ sql: normalized, params });
        if (options.failUpdate) throw new Error("database update failed");
        const id = String(params[0]);
        const target = rows.find((item) => item.id === id && item.tenant_id === tenant);
        if (!target) return { rows: [] as Row[] };
        if (normalized.includes("status = 'approved', bucket = $2, object_key = $3")) {
          if (target.status !== "pending") return { rows: [] as Row[] };
          target.status = "approved";
          target.bucket = String(params[1]);
          target.object_key = String(params[2]);
          target.updated_at = new Date();
          return { rows: [{ ...target }] as unknown as Row[] };
        }
        if (normalized.includes("SET status = 'approved'")) {
          if (target.status !== "pending") return { rows: [] as Row[] };
          target.status = "approved";
          target.updated_at = new Date();
          return { rows: [{ ...target }] as unknown as Row[] };
        }
        if (normalized.includes("SET status = 'withdrawn'")) {
          const expectedStatus = normalized.includes("AND status = 'pending'")
            ? "pending"
            : normalized.includes("AND status = 'approved'")
              ? "approved"
              : null;
          if (expectedStatus && target.status !== expectedStatus) return { rows: [] as Row[] };
          target.status = "withdrawn";
          target.updated_at = new Date();
          return {
            rows: (normalized.endsWith("RETURNING id")
              ? [{ id: target.id }]
              : [{ ...target }]) as unknown as Row[],
          };
        }
      }
      if (normalized.includes("record_commerce_audit")) {
        if (options.failAudit) throw new Error("audit failed");
        audits.push({
          action: String(params[0]),
          objectId: params[2] ? String(params[2]) : null,
          payload: JSON.parse(String(params[3])) as Record<string, unknown>,
        });
        return { rows: [] as Row[] };
      }
      throw new Error(`Unexpected SQL in fake client: ${normalized.slice(0, 120)}`);
    },
  };
  return { client, rows, audits, updates };
}

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = PUBLIC;
  process.env.R2_BUCKET = QUARANTINE;
  process.env.R2_ACCOUNT_ID = "test-account";
  process.env.R2_ACCESS_KEY_ID = "test-access";
  process.env.R2_SECRET_ACCESS_KEY = "test-secret";
  delete process.env.COMMERCE_MEDIA_QUARANTINE_BUCKET;
  process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL = "https://media.example.test";
});

afterEach(() => {
  process.env = { ...originalEnv };
});

const managedInput: CommerceMediaCreateInput = {
  businessId: BUSINESS,
  bucket: QUARANTINE,
  objectKey: QUARANTINE_KEY,
  publicPath: PUBLIC_PATH,
  contentType: "image/jpeg",
  byteSize: 1234,
  altText: "Dish",
  rightsNote: "Owned",
  visibility: "public",
};

describe("commerce media creation and approval bypass prevention", () => {
  it("rejects caller-supplied approval status in the service and never inserts approved", async () => {
    const { client, rows, audits } = fakeClient({ rows: [] });
    await expect(
      createMedia(client, { ...managedInput, status: "approved" } as CommerceMediaCreateInput),
    ).rejects.toMatchObject({ status: 400, code: "validation_failed" });
    expect(rows).toHaveLength(0);
    expect(audits).toHaveLength(0);
  });

  it("creates managed media pending in quarantine and records audit", async () => {
    const { client, rows, audits } = fakeClient({ rows: [] });
    const created = await createMedia(client, managedInput);
    expect(created.status).toBe("pending");
    expect(created.bucket).toBe(QUARANTINE);
    expect(created.object_key).toBe(QUARANTINE_KEY);
    expect(rows).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "commerce.media_created",
      payload: { status: "pending", approvalRequired: true, storage: "quarantine" },
    });
  });

  it("never allows direct creation in public bucket or private evidence paths", async () => {
    const { client } = fakeClient({ rows: [] });
    await expect(
      createMedia(client, {
        ...managedInput,
        bucket: PUBLIC,
        objectKey: `${TENANT}/${PUBLIC_PATH}`,
      }),
    ).rejects.toMatchObject({ status: 400, code: "media_bucket_not_allowed" });
    await expect(
      createMedia(client, {
        ...managedInput,
        bucket: QUARANTINE,
        objectKey: `${TENANT}/evidence/secret.jpg`,
      }),
    ).rejects.toMatchObject({ status: 400, code: "media_bucket_not_allowed" });
    await expect(
      createMedia(client, {
        ...managedInput,
        bucket: QUARANTINE,
        objectKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: `commerce/${UUID}.png`,
      }),
    ).rejects.toMatchObject({ status: 400, code: "media_bucket_not_allowed" });
  });

  it("creates external URL media pending and approves it without object storage", async () => {
    const { client, rows, audits } = fakeClient({ rows: [] });
    const created = await createMedia(client, {
      businessId: BUSINESS,
      bucket: "external",
      objectKey: "external/1",
      publicPath: "https://images.example.test/dish.jpg",
      contentType: "image/jpeg",
      visibility: "public",
    });
    expect(created.status).toBe("pending");
    const { storage, calls } = fakeStorage();
    const approved = await approveMedia(client, String(created.id), storage);
    expect(approved.status).toBe("approved");
    expect(rows[0]?.status).toBe("approved");
    expect(calls).toEqual([]);
    expect(audits.some((entry) => entry.action === "commerce.media_approved")).toBe(true);
  });
});

describe("commerce media approval and publication", () => {
  it("requires media.write permission for approval and preview", async () => {
    const { client } = fakeClient({
      rows: [row()],
      permissions: new Set(["commerce.catalogue.read"]),
    });
    const { storage, calls } = fakeStorage();
    await expect(approveMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 403,
      code: "permission_denied",
    });
    await expect(previewMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 403,
      code: "permission_denied",
    });
    expect(calls).not.toContain("publish");
  });

  it("approves by copying quarantine object to public storage, updating record and auditing", async () => {
    const { client, rows, audits } = fakeClient({ rows: [row()] });
    const { storage, calls } = fakeStorage();
    const approved = await approveMedia(client, MEDIA_ID, storage);
    expect(approved.status).toBe("approved");
    expect(approved.bucket).toBe(PUBLIC);
    expect(approved.object_key).toBe(`${TENANT}/${PUBLIC_PATH}`);
    expect(calls).toEqual(["publish", "deleteQuarantine"]);
    expect(audits).toEqual([
      expect.objectContaining({
        action: "commerce.media_approved",
        objectId: MEDIA_ID,
        payload: expect.objectContaining({ publication: "published", publicPath: PUBLIC_PATH }),
      }),
    ]);
    // Retry is idempotent and does not copy, update or audit again.
    const replay = await approveMedia(client, MEDIA_ID, storage);
    expect(replay.status).toBe("approved");
    expect(calls).toEqual(["publish", "deleteQuarantine"]);
    expect(audits).toHaveLength(1);
    expect(rows[0]?.status).toBe("approved");
  });

  it("normalizes PostgreSQL bigint byte_size strings before publication validation", async () => {
    const { client, rows, audits } = fakeClient({ rows: [row({ byte_size: "1234" })] });
    let publishRequest: Parameters<CommerceMediaStorage["publishObject"]>[0] | undefined;
    const { storage, calls } = fakeStorage({
      async publishObject(request) {
        publishRequest = request;
        calls.push("publish");
        return { bucket: PUBLIC, objectKey: `${request.authorisedTenantId}/${request.publicPath}` };
      },
    });
    const approved = await approveMedia(client, MEDIA_ID, storage);
    expect(approved.status).toBe("approved");
    expect(publishRequest?.expectedByteSize).toBe(1234);
    expect(calls).toEqual(["publish", "deleteQuarantine"]);
    expect(rows[0]?.status).toBe("approved");
    expect(audits).toEqual([
      expect.objectContaining({ action: "commerce.media_approved", objectId: MEDIA_ID }),
    ]);
  });

  it("keeps media pending and unaudited when publication copy fails", async () => {
    const { client, rows, audits, updates } = fakeClient({ rows: [row()] });
    const { storage } = fakeStorage({
      async publishObject() {
        throw new Error("copy failed");
      },
    });
    await expect(approveMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 503,
      code: "media_publication_failed",
    });
    expect(rows[0]?.status).toBe("pending");
    expect(rows[0]?.bucket).toBe(QUARANTINE);
    expect(updates).toHaveLength(0);
    expect(audits).toHaveLength(0);
  });

  it("compensates a successful copy when the database update fails", async () => {
    const { client, rows, audits } = fakeClient({ rows: [row()], failUpdate: true });
    const { storage, calls } = fakeStorage();
    await expect(approveMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 503,
      code: "media_publication_failed",
    });
    expect(calls).toEqual(["publish", "deletePublic"]);
    expect(rows[0]?.status).toBe("pending");
    expect(audits).toHaveLength(0);
  });

  it("retries safely after a failed publication once storage recovers", async () => {
    const { client, rows } = fakeClient({ rows: [row()] });
    let fail = true;
    const { storage, calls } = fakeStorage({
      async publishObject(request) {
        calls.push(fail ? "publish-fail" : "publish");
        if (fail) throw new Error("copy failed");
        return { bucket: PUBLIC, objectKey: `${request.authorisedTenantId}/${request.publicPath}` };
      },
    });
    await expect(approveMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      code: "media_publication_failed",
    });
    expect(rows[0]?.status).toBe("pending");
    fail = false;
    const approved = await approveMedia(client, MEDIA_ID, storage);
    expect(approved.status).toBe("approved");
    expect(calls).toEqual(["publish-fail", "publish", "deleteQuarantine"]);
  });

  it("prevents Tenant A from approving or previewing Tenant B media", async () => {
    const other = row({ tenant_id: OTHER_TENANT, business_id: OTHER_BUSINESS });
    const { client } = fakeClient({ rows: [other], tenant: TENANT });
    const { storage, calls } = fakeStorage();
    await expect(approveMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 404,
      code: "media_not_found",
    });
    await expect(previewMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 404,
      code: "media_not_found",
    });
    expect(calls).toEqual([]);
  });

  it("provides a short-lived signed preview for permitted administrators on pending media", async () => {
    const { client } = fakeClient({ rows: [row()] });
    const { storage, calls } = fakeStorage();
    const preview = await previewMedia(client, MEDIA_ID, storage);
    expect(preview).toMatchObject({
      url: "https://example.r2/signed-preview",
      expiresInSeconds: 300,
      bucket: QUARANTINE,
      objectKey: QUARANTINE_KEY,
      external: false,
    });
    expect(calls).toEqual(["preview"]);
  });

  it("returns a tenant-prefixed public URL for approved managed media preview", async () => {
    const approved = row({
      status: "approved",
      bucket: PUBLIC,
      object_key: `${TENANT}/${PUBLIC_PATH}`,
    });
    const { client } = fakeClient({ rows: [approved] });
    const { storage, calls } = fakeStorage();
    const preview = await previewMedia(client, MEDIA_ID, storage);
    expect(preview).toMatchObject({
      url: `https://media.example.test/${TENANT}/${PUBLIC_PATH}`,
      expiresInSeconds: 0,
      bucket: PUBLIC,
      objectKey: `${TENANT}/${PUBLIC_PATH}`,
      external: true,
    });
    expect(calls).toEqual([]);
  });

  it("rejects a pending quarantine upload and removes the object before marking withdrawn", async () => {
    const { client, audits } = fakeClient({ rows: [row()] });
    const { storage, calls } = fakeStorage();
    const rejected = await rejectMedia(client, MEDIA_ID, storage);
    expect(rejected.status).toBe("withdrawn");
    expect(calls).toEqual(["deleteQuarantine"]);
    expect(audits).toEqual([
      expect.objectContaining({ action: "commerce.media_rejected", objectId: MEDIA_ID }),
    ]);
  });

  it("does not mark rejected when quarantine cleanup fails", async () => {
    const { client, rows, audits } = fakeClient({ rows: [row()] });
    const { storage } = fakeStorage({
      async deleteQuarantineObject() {
        throw new Error("delete failed");
      },
    });
    await expect(rejectMedia(client, MEDIA_ID, storage)).rejects.toMatchObject({
      status: 503,
      code: "media_cleanup_failed",
    });
    expect(rows[0]?.status).toBe("pending");
    expect(audits).toHaveLength(0);
  });

  it("withdraws approved managed media by deleting the public object before status change", async () => {
    const { client, rows, audits } = fakeClient({
      rows: [row({ status: "approved", bucket: PUBLIC, object_key: `${TENANT}/${PUBLIC_PATH}` })],
    });
    const { storage, calls } = fakeStorage();
    const withdrawn = await withdrawMedia(client, MEDIA_ID, storage);
    expect(withdrawn.status).toBe("withdrawn");
    expect(calls).toEqual(["deletePublic"]);
    expect(audits[0]).toMatchObject({ action: "commerce.media_withdrawn" });
    const failedClient = fakeClient({
      rows: [row({ status: "approved", bucket: PUBLIC, object_key: `${TENANT}/${PUBLIC_PATH}` })],
    }).client;
    const failingStorage = fakeStorage({
      async deletePublicObject() {
        throw new Error("delete failed");
      },
    }).storage;
    await expect(withdrawMedia(failedClient, MEDIA_ID, failingStorage)).rejects.toMatchObject({
      status: 503,
      code: "media_cleanup_failed",
    });
    expect(rows[0]?.status).toBe("withdrawn");
  });
});

describe("abandoned quarantine cleanup", () => {
  it("removes expired pending quarantine objects, marks them withdrawn and audits", async () => {
    const old = row({ created_at: new Date("2020-01-01T00:00:00.000Z") });
    const { client, rows, audits } = fakeClient({ rows: [old], cleanupCandidates: [old] });
    const { storage, calls } = fakeStorage();
    const result = await cleanupAbandonedMedia(client, {
      retentionHours: 24,
      storage,
    });
    expect(result).toEqual({ scanned: 1, withdrawn: 1, failed: 0, skipped: 0 });
    expect(rows[0]?.status).toBe("withdrawn");
    expect(calls).toEqual(["deleteQuarantine"]);
    expect(audits[0]).toMatchObject({
      action: "commerce.media_quarantine_expired",
      payload: { reason: "retention_expired" },
    });
  });

  it("leaves failed cleanup rows pending and skips businesses without media permission", async () => {
    const old = row({ created_at: new Date("2020-01-01T00:00:00.000Z") });
    const { client, rows } = fakeClient({ rows: [old], cleanupCandidates: [old] });
    const { storage } = fakeStorage({
      async deleteQuarantineObject() {
        throw new Error("delete failed");
      },
    });
    const failed = await cleanupAbandonedMedia(client, { retentionHours: 24, storage });
    expect(failed).toMatchObject({ withdrawn: 0, failed: 1 });
    expect(rows[0]?.status).toBe("pending");

    const unauthorizedClient = fakeClient({
      rows: [old],
      cleanupCandidates: [old],
      permissions: new Set(["commerce.catalogue.read"]),
    });
    const skipped = await cleanupAbandonedMedia(unauthorizedClient.client, {
      retentionHours: 24,
      storage: fakeStorage().storage,
    });
    expect(skipped).toMatchObject({ withdrawn: 0, skipped: 1 });
    expect(unauthorizedClient.rows[0]?.status).toBe("pending");
  });

  it("runs scheduled cross-tenant cleanup using maintenance database helpers", async () => {
    const calls: string[] = [];
    const client: SessionQueryClient = {
      async query<Row extends Record<string, unknown>>(sql: string) {
        if (sql.includes("storefront_media_quarantine_candidates")) {
          return {
            rows: [
              {
                media_id: "aa000000-0000-4000-8000-000000000009",
                tenant_id: TENANT,
                business_id: BUSINESS,
                bucket: QUARANTINE,
                object_key: `${TENANT}/commerce-quarantine/44444444-4444-4444-8444-444444444444.jpg`,
                public_path: "commerce/44444444-4444-4444-8444-444444444444.jpg",
              },
            ] as unknown as Row[],
          };
        }
        if (sql.includes("storefront_media_quarantine_expire")) {
          calls.push("expire");
          return { rows: [{ expired: true }] as unknown as Row[] };
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      },
    };
    const { storage, calls: storageCalls } = fakeStorage();
    const result = await cleanupExpiredQuarantineAcrossTenants(client, {
      retentionHours: 24,
      storage,
    });
    expect(result).toEqual({ scanned: 1, withdrawn: 1, failed: 0, skipped: 0 });
    expect(storageCalls).toEqual(["deleteQuarantine"]);
    expect(calls).toEqual(["expire"]);
  });
});

describe("external URL media lifecycle", () => {
  it("keeps external URLs as pending references without fetching, and approves without storage copy", async () => {
    const fetchSpy = jest.spyOn(global, "fetch");
    const { client, rows, audits } = fakeClient({ rows: [] });
    const created = await createMedia(client, {
      businessId: BUSINESS,
      bucket: "external",
      objectKey: "external/dish-1",
      publicPath: "https://images.example.test/dish.jpg",
      contentType: "image/jpeg",
      visibility: "public",
    });
    expect(created.status).toBe("pending");
    expect(created.bucket).toBe("external");
    expect(fetchSpy).not.toHaveBeenCalled();
    const { storage, calls } = fakeStorage();
    const preview = await previewMedia(client, MEDIA_ID, storage);
    expect(preview).toMatchObject({
      url: "https://images.example.test/dish.jpg",
      external: true,
      expiresInSeconds: 0,
    });
    const approved = await approveMedia(client, MEDIA_ID, storage);
    expect(approved.status).toBe("approved");
    expect(rows[0]?.status).toBe("approved");
    expect(calls).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(audits.some((entry) => entry.action === "commerce.media_approved")).toBe(true);
    fetchSpy.mockRestore();
  });

  it("rejects unsafe or unsupported external URLs at creation and approval", async () => {
    const { client, rows, audits } = fakeClient({ rows: [] });
    for (const publicPath of [
      "http://127.0.0.1/private.jpg",
      "https://localhost/private.jpg",
      "https://192.168.1.2/private.jpg",
      "javascript:alert(1)",
    ]) {
      await expect(
        createMedia(client, {
          businessId: BUSINESS,
          bucket: "external",
          objectKey: "external/unsafe",
          publicPath,
          contentType: "image/jpeg",
          visibility: "public",
        }),
      ).rejects.toMatchObject({ status: 400, code: "validation_failed" });
    }
    await expect(
      createMedia(client, {
        businessId: BUSINESS,
        bucket: "external",
        objectKey: "external/svg",
        publicPath: "https://images.example.test/vector.svg",
        contentType: "image/svg+xml" as never,
        visibility: "public",
      }),
    ).rejects.toMatchObject({ status: 400, code: "validation_failed" });
    expect(rows).toHaveLength(0);
    expect(audits).toHaveLength(0);

    const legacy = fakeClient({
      rows: [
        row({
          bucket: "external",
          object_key: "external/legacy",
          public_path: "https://127.0.0.1/private.jpg",
        }),
      ],
    });
    await expect(
      approveMedia(legacy.client, MEDIA_ID, fakeStorage().storage),
    ).rejects.toMatchObject({
      status: 400,
      code: "media_external_url_invalid",
    });
    expect(legacy.rows[0]?.status).toBe("pending");
    expect(legacy.audits).toHaveLength(0);
  });

  it("rejecting and withdrawing external media only changes BOMI visibility and never deletes third-party objects", async () => {
    const pendingClient = fakeClient({
      rows: [
        row({
          bucket: "external",
          object_key: "external/pending",
          public_path: "https://images.example.test/pending.jpg",
        }),
      ],
    });
    const pendingStorage = fakeStorage();
    const rejected = await rejectMedia(pendingClient.client, MEDIA_ID, pendingStorage.storage);
    expect(rejected.status).toBe("withdrawn");
    expect(pendingStorage.calls).toEqual([]);
    expect(pendingClient.audits[0]).toMatchObject({ action: "commerce.media_rejected" });

    const approvedClient = fakeClient({
      rows: [
        row({
          status: "approved",
          bucket: "external",
          object_key: "external/approved",
          public_path: "https://images.example.test/approved.jpg",
        }),
      ],
    });
    const approvedStorage = fakeStorage();
    const withdrawn = await withdrawMedia(approvedClient.client, MEDIA_ID, approvedStorage.storage);
    expect(withdrawn.status).toBe("withdrawn");
    expect(approvedStorage.calls).toEqual([]);
    expect(approvedClient.audits[0]).toMatchObject({ action: "commerce.media_withdrawn" });
  });
});
