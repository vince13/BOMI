import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { CommerceMediaStorage } from "../../../infrastructure/storage/r2-media-storage";
import { inventoryMediaBucketOrphans } from "./media-orphan-inventory";

const PUBLIC = "bomi-public-media";
const QUARANTINE = "bomi-evidence-dev";
const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const FILE_1 = "11111111-1111-4111-8111-111111111111.jpg";
const FILE_2 = "22222222-2222-4222-8222-222222222222.jpg";
const FILE_3 = "33333333-3333-4333-8333-333333333333.jpg";
const FILE_4 = "44444444-4444-4444-8444-444444444444.jpg";
const FILE_5 = "55555555-5555-4555-8555-555555555555.jpg";
const FILE_6 = "66666666-6666-4666-8666-666666666666.jpg";

function mediaRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: "aa000000-0000-4000-8000-000000000001",
    tenant_id: TENANT_A,
    business_id: BUSINESS_A,
    bucket: PUBLIC,
    object_key: `${TENANT_A}/commerce/${FILE_1}`,
    public_path: `commerce/${FILE_1}`,
    visibility: "public",
    status: "approved",
    product_link_count: 1,
    published_link_count: 1,
    ...overrides,
  };
}

function fakeDb(records: Array<Record<string, unknown>>, tenants = [TENANT_A, TENANT_B]) {
  const queries: string[] = [];
  const client: SessionQueryClient = {
    async query<Row extends Record<string, unknown>>(sql: string) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      queries.push(normalized);
      if (
        normalized.startsWith("SELECT media.id") &&
        normalized.includes("FROM commerce_media AS media")
      ) {
        return { rows: records as unknown as Row[] };
      }
      if (normalized === "SELECT id FROM tenants ORDER BY id ASC") {
        return { rows: tenants.map((id) => ({ id })) as unknown as Row[] };
      }
      throw new Error(`Unexpected SQL in orphan inventory fake: ${normalized.slice(0, 120)}`);
    },
  };
  return { client, queries };
}

function fakeStorage(
  buckets: {
    public: Array<{ key: string; size: number | null; lastModified: string | null }>;
    quarantine: Array<{ key: string; size: number | null; lastModified: string | null }>;
  },
  options: { truncated?: boolean } = {},
) {
  const listCalls: Array<{ bucket: string; prefix?: string; maxObjects?: number }> = [];
  const mutations: string[] = [];
  const storage: CommerceMediaStorage = {
    publicBucket: PUBLIC,
    quarantineBucket: QUARANTINE,
    async listObjects(request) {
      listCalls.push({
        bucket: request.bucket,
        prefix: request.prefix,
        maxObjects: request.maxObjects,
      });
      const source = request.bucket === "public" ? buckets.public : buckets.quarantine;
      const filtered = request.prefix
        ? source.filter((object) => object.key.startsWith(request.prefix!))
        : source;
      return {
        objects: filtered.slice(0, request.maxObjects ?? filtered.length),
        truncated:
          options.truncated === true || filtered.length > (request.maxObjects ?? filtered.length),
      };
    },
    async createQuarantineUpload() {
      mutations.push("upload");
      throw new Error("must not mutate");
    },
    async createQuarantineDownload() {
      mutations.push("preview");
      throw new Error("must not mutate");
    },
    async publishObject() {
      mutations.push("publish");
      throw new Error("must not mutate");
    },
    async deleteQuarantineObject() {
      mutations.push("deleteQuarantine");
      throw new Error("must not mutate");
    },
    async deletePublicObject() {
      mutations.push("deletePublic");
      throw new Error("must not mutate");
    },
    async quarantineLegacyPublicObject() {
      mutations.push("quarantineLegacy");
      throw new Error("must not mutate");
    },
  };
  return { storage, listCalls, mutations };
}

describe("managed product-media orphan inventory (dry-run only)", () => {
  it("classifies public and dedicated quarantine objects without mutating storage", async () => {
    const records = [
      mediaRecord(),
      mediaRecord({
        id: "aa000000-0000-4000-8000-000000000002",
        bucket: PUBLIC,
        object_key: `${TENANT_A}/commerce/${FILE_2}`,
        public_path: `commerce/${FILE_2}`,
        status: "pending",
        product_link_count: 0,
        published_link_count: 0,
      }),
      mediaRecord({
        id: "aa000000-0000-4000-8000-000000000003",
        bucket: QUARANTINE,
        object_key: `${TENANT_A}/commerce-quarantine/${FILE_3}`,
        public_path: `commerce/${FILE_3}`,
        status: "pending",
        visibility: "public",
        product_link_count: 0,
        published_link_count: 0,
      }),
      mediaRecord({
        id: "aa000000-0000-4000-8000-000000000004",
        tenant_id: TENANT_B,
        bucket: QUARANTINE,
        object_key: `${TENANT_B}/commerce-quarantine/${FILE_4}`,
        public_path: `commerce/${FILE_4}`,
        status: "approved",
        visibility: "private",
        product_link_count: 1,
        published_link_count: 0,
      }),
    ];
    const db = fakeDb(records);
    const fake = fakeStorage({
      public: [
        {
          key: `${TENANT_A}/commerce/${FILE_1}`,
          size: 100,
          lastModified: "2026-12-01T00:00:00.000Z",
        },
        {
          key: `${TENANT_A}/commerce/${FILE_2}`,
          size: 120,
          lastModified: "2026-12-02T00:00:00.000Z",
        },
        {
          key: `${TENANT_A}/commerce/${FILE_5}`,
          size: 140,
          lastModified: "2026-12-03T00:00:00.000Z",
        },
        { key: "unsafe/outside.jpg", size: 10, lastModified: null },
      ],
      quarantine: [
        { key: `${TENANT_A}/commerce-quarantine/${FILE_3}`, size: 200, lastModified: null },
        { key: `${TENANT_B}/commerce-quarantine/${FILE_4}`, size: 300, lastModified: null },
        { key: `${TENANT_B}/commerce-quarantine/${FILE_6}`, size: 400, lastModified: null },
        { key: "rogue/key.jpg", size: 50, lastModified: null },
      ],
    });
    const report = await inventoryMediaBucketOrphans({
      client: db.client,
      storage: fake.storage,
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      quarantineSharedWithEvidence: false,
      runId: "orphan-run-1",
    });
    expect(report).toMatchObject({
      runId: "orphan-run-1",
      mode: "orphan_inventory_dry_run",
      quarantineSharedWithEvidence: false,
      counts: {
        publicObjectsListed: 4,
        quarantineObjectsListed: 4,
        linkedApprovedMedia: 1,
        linkedUnpublishedMedia: 3,
        orphanedNoDatabaseRecord: 2,
        unknownOwnershipOrUnsafePath: 2,
        truncated: false,
      },
    });
    expect(fake.mutations).toEqual([]);
    expect(fake.listCalls).toEqual([
      { bucket: "public", prefix: undefined, maxObjects: 2000 },
      { bucket: "quarantine", prefix: undefined, maxObjects: 2000 },
    ]);
    const byKey = Object.fromEntries(report.objects.map((item) => [item.key, item]));
    expect(byKey[`${TENANT_A}/commerce/${FILE_1}`]).toMatchObject({
      classification: "linked_approved_media",
      mediaId: "aa000000-0000-4000-8000-000000000001",
      tenantId: TENANT_A,
      productLinkCount: 1,
      publishedProductLinkCount: 1,
    });
    expect(byKey[`${TENANT_A}/commerce/${FILE_2}`]).toMatchObject({
      classification: "linked_unpublished_media",
      status: "pending",
    });
    expect(byKey[`${TENANT_A}/commerce/${FILE_5}`]).toMatchObject({
      classification: "orphaned_no_database_record",
      mediaId: null,
      tenantId: TENANT_A,
    });
    expect(byKey["unsafe/outside.jpg"]).toMatchObject({
      classification: "unknown_ownership_or_unsafe_path",
      tenantId: null,
    });
    expect(byKey[`${TENANT_A}/commerce-quarantine/${FILE_3}`]).toMatchObject({
      classification: "linked_unpublished_media",
      status: "pending",
    });
    expect(byKey[`${TENANT_B}/commerce-quarantine/${FILE_4}`]).toMatchObject({
      classification: "linked_unpublished_media",
      visibility: "private",
      status: "approved",
    });
    expect(byKey[`${TENANT_B}/commerce-quarantine/${FILE_6}`]).toMatchObject({
      classification: "orphaned_no_database_record",
    });
  });

  it("scopes quarantine listing to tenant commerce-quarantine prefixes in the shared evidence bucket", async () => {
    const records = [
      mediaRecord({
        id: "aa000000-0000-4000-8000-000000000003",
        bucket: QUARANTINE,
        object_key: `${TENANT_A}/commerce-quarantine/${FILE_3}`,
        public_path: `commerce/${FILE_3}`,
        status: "pending",
        product_link_count: 0,
        published_link_count: 0,
      }),
    ];
    const db = fakeDb(records);
    const fake = fakeStorage({
      public: [],
      quarantine: [
        { key: `${TENANT_A}/commerce-quarantine/${FILE_3}`, size: 1, lastModified: null },
        { key: `${TENANT_A}/commerce-quarantine/${FILE_5}`, size: 1, lastModified: null },
        { key: `${TENANT_A}/evidence/private-evidence.pdf`, size: 1, lastModified: null },
        { key: `${TENANT_B}/evidence/other-private.pdf`, size: 1, lastModified: null },
        { key: `${TENANT_B}/commerce-quarantine/${FILE_6}`, size: 1, lastModified: null },
      ],
    });
    const report = await inventoryMediaBucketOrphans({
      client: db.client,
      storage: fake.storage,
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      quarantineSharedWithEvidence: true,
      tenantIds: [TENANT_A, TENANT_B],
    });
    expect(fake.listCalls).toEqual([
      { bucket: "public", prefix: undefined, maxObjects: 2000 },
      { bucket: "quarantine", prefix: `${TENANT_A}/commerce-quarantine/`, maxObjects: 2000 },
      { bucket: "quarantine", prefix: `${TENANT_B}/commerce-quarantine/`, maxObjects: 1998 },
    ]);
    expect(report.counts).toMatchObject({
      publicObjectsListed: 0,
      quarantineObjectsListed: 3,
      linkedUnpublishedMedia: 1,
      orphanedNoDatabaseRecord: 2,
      unknownOwnershipOrUnsafePath: 0,
    });
    const keys = report.objects.map((item) => item.key);
    expect(keys).not.toContain(`${TENANT_A}/evidence/private-evidence.pdf`);
    expect(keys).not.toContain(`${TENANT_B}/evidence/other-private.pdf`);
    expect(fake.mutations).toEqual([]);
  });

  it("flags tenant mismatch as unknown ownership and never deletes or changes records", async () => {
    const records = [
      mediaRecord({
        id: "aa000000-0000-4000-8000-000000000007",
        tenant_id: TENANT_B,
        bucket: PUBLIC,
        object_key: `${TENANT_A}/commerce/${FILE_5}`,
        public_path: `commerce/${FILE_5}`,
        status: "approved",
      }),
    ];
    const db = fakeDb(records);
    const fake = fakeStorage(
      {
        public: [{ key: `${TENANT_A}/commerce/${FILE_5}`, size: 1, lastModified: null }],
        quarantine: [],
      },
      { truncated: true },
    );
    const report = await inventoryMediaBucketOrphans({
      client: db.client,
      storage: fake.storage,
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      quarantineSharedWithEvidence: false,
    });
    expect(report.counts).toMatchObject({
      linkedApprovedMedia: 0,
      linkedUnpublishedMedia: 0,
      orphanedNoDatabaseRecord: 0,
      unknownOwnershipOrUnsafePath: 1,
      truncated: true,
    });
    expect(report.objects[0]).toMatchObject({
      classification: "unknown_ownership_or_unsafe_path",
      tenantId: TENANT_A,
      mediaId: "aa000000-0000-4000-8000-000000000007",
      note: "Object key tenant does not match database media tenant ownership.",
    });
    expect(db.queries.some((query) => /DELETE|UPDATE|INSERT/i.test(query))).toBe(false);
    expect(fake.mutations).toEqual([]);
  });
});
