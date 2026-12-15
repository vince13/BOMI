import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { CommerceMediaStorage } from "../../../infrastructure/storage/r2-media-storage";
import {
  classifyLegacyPublicMedia,
  remediateLegacyPublicMedia,
  type LegacyPublicMediaRow,
} from "./media-remediation";

const PUBLIC = "bomi-public-media";
const QUARANTINE = "bomi-evidence-dev";
const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const BUSINESS_B = "b2000000-0000-4000-8000-000000000002";

function mediaRow(overrides: Partial<LegacyPublicMediaRow> = {}): LegacyPublicMediaRow {
  const uuid = overrides.id ?? "aa000000-0000-4000-8000-000000000001";
  const tenant = overrides.tenant_id ?? TENANT_A;
  const path = overrides.public_path ?? `commerce/${uuid}.jpg`;
  return {
    id: uuid,
    tenant_id: tenant,
    business_id: BUSINESS_A,
    bucket: PUBLIC,
    object_key: `${tenant}/${path}`,
    public_path: path,
    content_type: "image/jpeg",
    byte_size: 1234,
    visibility: "public",
    status: "approved",
    created_at: new Date("2026-12-01T00:00:00.000Z"),
    remediation_recorded: false,
    ...overrides,
  };
}

function fakeStorage() {
  const calls: Array<{
    method: string;
    tenantId?: string;
    publicPath?: string;
    bucket?: string;
    key?: string;
  }> = [];
  const moved = new Set<string>();
  const state: {
    failNextMove?: boolean;
    failMovePaths?: Set<string>;
    failDeletePaths?: Set<string>;
  } = {};
  const storage: CommerceMediaStorage = {
    publicBucket: PUBLIC,
    quarantineBucket: QUARANTINE,
    async createQuarantineUpload() {
      throw new Error("not used");
    },
    async createQuarantineDownload() {
      throw new Error("not used");
    },
    async publishObject() {
      throw new Error("not used");
    },
    async deleteQuarantineObject(request) {
      calls.push({
        method: "deleteQuarantine",
        tenantId: request.authorisedTenantId,
        key: request.objectKey,
      });
    },
    async deletePublicObject(request) {
      calls.push({
        method: "deletePublic",
        tenantId: request.authorisedTenantId,
        publicPath: request.publicPath,
      });
      if (state.failDeletePaths?.has(`${request.authorisedTenantId}:${request.publicPath}`)) {
        throw new Error("delete failed");
      }
      moved.add(`removed:${request.authorisedTenantId}:${request.publicPath}`);
    },
    async listObjects() {
      return { objects: [], truncated: false };
    },
    async quarantineLegacyPublicObject(request) {
      const key = `${request.authorisedTenantId}:${request.publicPath}`;
      calls.push({
        method: "quarantineLegacy",
        tenantId: request.authorisedTenantId,
        publicPath: request.publicPath,
        bucket: QUARANTINE,
        key: request.publicPath,
      });
      if (state.failNextMove) {
        state.failNextMove = false;
        throw new Error("copy failed");
      }
      if (state.failMovePaths?.has(key)) throw new Error("copy failed");
      if (moved.has(`quarantine:${key}`)) {
        return {
          bucket: QUARANTINE,
          objectKey: `${request.authorisedTenantId}/commerce-quarantine/${request.publicPath.slice("commerce/".length)}`,
          outcome: "already_quarantined" as const,
        };
      }
      moved.add(`quarantine:${key}`);
      return {
        bucket: QUARANTINE,
        objectKey: `${request.authorisedTenantId}/commerce-quarantine/${request.publicPath.slice("commerce/".length)}`,
        outcome: "moved" as const,
      };
    },
  };
  return { storage, calls, state, moved };
}

function fakeDb(initialRows: LegacyPublicMediaRow[]) {
  const rows = initialRows.map((row) => ({ ...row }));
  const audits: Array<{ tenantId: string; mediaId: string; payload: Record<string, unknown> }> = [];
  const queries: string[] = [];
  const state: { failUpdateOnce?: boolean; writeCount: number } = { writeCount: 0 };
  const client: SessionQueryClient = {
    async query<Row extends Record<string, unknown>>(sql: string, params: readonly unknown[] = []) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      queries.push(normalized);
      if (normalized === "BEGIN" || normalized === "COMMIT" || normalized === "ROLLBACK") {
        return { rows: [] as Row[] };
      }
      if (normalized.startsWith("SELECT") && normalized.includes("FROM commerce_media AS media")) {
        const bucket = String(params[0]);
        return {
          rows: rows
            .filter((row) => row.bucket === bucket)
            .map((row) => ({
              ...row,
              remediation_recorded: audits.some(
                (audit) =>
                  audit.mediaId === row.id && audit.payload.outcome === "removed_public_copy",
              ),
            })) as unknown as Row[],
        };
      }
      if (normalized.startsWith("UPDATE commerce_media")) {
        state.writeCount += 1;
        if (state.failUpdateOnce) {
          state.failUpdateOnce = false;
          throw new Error("db update failed");
        }
        const [id, tenantId, newBucket, newKey, oldBucket, oldKey, status, visibility] =
          params.map(String);
        const target = rows.find(
          (row) =>
            row.id === id &&
            row.tenant_id === tenantId &&
            row.bucket === oldBucket &&
            row.object_key === oldKey &&
            row.status === status &&
            row.visibility === visibility,
        );
        if (!target) return { rows: [] as Row[] };
        target.bucket = newBucket!;
        target.object_key = newKey!;
        return { rows: [{ id: target.id }] as unknown as Row[] };
      }
      if (normalized.startsWith("INSERT INTO audit_events")) {
        state.writeCount += 1;
        audits.push({
          tenantId: String(params[0]),
          mediaId: String(params[1]),
          payload: JSON.parse(String(params[2])) as Record<string, unknown>,
        });
        return { rows: [] as Row[] };
      }
      throw new Error(`Unexpected SQL: ${normalized.slice(0, 140)}`);
    },
  };
  return { client, rows, audits, queries, state };
}

function verifier(afterStatus = 404) {
  const calls: string[] = [];
  const verify = async (tenantId: string, publicPath: string) => {
    calls.push(`${tenantId}/${publicPath}`);
    return { status: afterStatus, accessible: afterStatus >= 200 && afterStatus < 400 };
  };
  return { verify, calls };
}

describe("legacy public-media classification", () => {
  it("preserves valid approved public media and classifies unpublished objects", () => {
    expect(classifyLegacyPublicMedia(mediaRow(), PUBLIC)).toBe("preserve_approved_public");
    expect(classifyLegacyPublicMedia(mediaRow({ status: "pending" }), PUBLIC)).toBe(
      "move_pending_to_quarantine",
    );
    expect(
      classifyLegacyPublicMedia(mediaRow({ status: "approved", visibility: "private" }), PUBLIC),
    ).toBe("move_private_approved_to_quarantine");
    expect(classifyLegacyPublicMedia(mediaRow({ status: "withdrawn" }), PUBLIC)).toBe(
      "remove_withdrawn_public",
    );
    expect(
      classifyLegacyPublicMedia(
        mediaRow({ status: "withdrawn", remediation_recorded: true }),
        PUBLIC,
      ),
    ).toBe("already_removed_public_copy");
    expect(
      classifyLegacyPublicMedia(
        mediaRow({ object_key: `${TENANT_A}/commerce/different.jpg` }),
        PUBLIC,
      ),
    ).toBe("manual_review_invalid_path");
    expect(
      classifyLegacyPublicMedia(
        mediaRow({
          public_path: "products/legacy.jpg",
          object_key: `${TENANT_A}/products/legacy.jpg`,
        }),
        PUBLIC,
      ),
    ).toBe("manual_review_invalid_path");
  });
});

describe("legacy public-media remediation", () => {
  it("supports a non-destructive dry-run with inventory, plan and exposure check", async () => {
    const rows = [
      mediaRow({ id: "aa000000-0000-4000-8000-000000000001" }),
      mediaRow({ id: "aa000000-0000-4000-8000-000000000002", status: "pending" }),
      mediaRow({
        id: "aa000000-0000-4000-8000-000000000003",
        status: "approved",
        visibility: "private",
      }),
      mediaRow({ id: "aa000000-0000-4000-8000-000000000004", status: "withdrawn" }),
      mediaRow({
        id: "aa000000-0000-4000-8000-000000000005",
        object_key: `${TENANT_A}/commerce/mismatch.jpg`,
      }),
    ];
    const db = fakeDb(rows);
    const check = verifier(200);
    const report = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "dry_run",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      verifyAnonymousAccess: check.verify,
    });
    expect(report.mode).toBe("dry_run");
    expect(report.counts).toMatchObject({
      inventory: 5,
      preservedApprovedPublic: 1,
      unpublishedManagedObjects: 3,
      plannedMoveToQuarantine: 2,
      plannedRemovePublicCopy: 1,
      manualReview: 1,
      movedToQuarantine: 0,
      removedPublicCopy: 0,
      failed: 0,
      verificationFailed: 3,
    });
    expect(report.objects.map((item) => item.outcome)).toEqual([
      "planned_preserve_approved",
      "planned_move_to_quarantine",
      "planned_move_to_quarantine",
      "planned_remove_public_copy",
      "manual_review",
    ]);
    expect(report.objects[0]?.anonymousGetStatus).toBeNull();
    expect(report.objects[1]).toMatchObject({
      anonymousGetStatus: 200,
      anonymousAccessible: true,
    });
    expect(db.state.writeCount).toBe(0);
    expect(db.audits).toHaveLength(0);
    expect(check.calls).toHaveLength(3);
    expect(check.calls.every((call) => call.startsWith(`${TENANT_A}/commerce/`))).toBe(true);
  });

  it("applies the plan: preserves approved media, moves unpublished to quarantine, removes withdrawn copies and audits outcomes", async () => {
    const approved = mediaRow({ id: "aa000000-0000-4000-8000-000000000001" });
    const pending = mediaRow({
      id: "aa000000-0000-4000-8000-000000000002",
      status: "pending",
    });
    const privateApproved = mediaRow({
      id: "aa000000-0000-4000-8000-000000000003",
      status: "approved",
      visibility: "private",
    });
    const withdrawn = mediaRow({
      id: "aa000000-0000-4000-8000-000000000004",
      status: "withdrawn",
    });
    const otherTenant = mediaRow({
      id: "aa000000-0000-4000-8000-000000000005",
      tenant_id: TENANT_B,
      business_id: BUSINESS_B,
      status: "pending",
    });
    const db = fakeDb([approved, pending, privateApproved, withdrawn, otherTenant]);
    const { storage, calls } = fakeStorage();
    const check = verifier(404);
    const report = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
      runId: "remediation-run-1",
    });
    expect(report.counts).toMatchObject({
      inventory: 5,
      preservedApprovedPublic: 1,
      movedToQuarantine: 3,
      removedPublicCopy: 1,
      failed: 0,
      verificationFailed: 0,
    });
    // Approved public media preserved untouched.
    expect(db.rows.find((row) => row.id === approved.id)).toMatchObject({
      bucket: PUBLIC,
      object_key: approved.object_key,
      status: "approved",
    });
    // Pending/private approved objects move to tenant-owned quarantine keys.
    for (const row of [pending, privateApproved, otherTenant]) {
      const updated = db.rows.find((item) => item.id === row.id)!;
      expect(updated.bucket).toBe(QUARANTINE);
      expect(updated.object_key).toBe(
        `${row.tenant_id}/commerce-quarantine/${row.public_path.slice("commerce/".length)}`,
      );
      expect(updated.status).toBe(row.status);
      expect(updated.visibility).toBe(row.visibility);
    }
    // Withdrawn record metadata preserved; public copy removed and audited.
    expect(db.rows.find((row) => row.id === withdrawn.id)).toMatchObject({
      bucket: PUBLIC,
      object_key: withdrawn.object_key,
      status: "withdrawn",
    });
    expect(calls.filter((call) => call.method === "quarantineLegacy")).toHaveLength(3);
    expect(
      calls
        .filter((call) => call.method === "quarantineLegacy")
        .map((call) => call.tenantId)
        .sort(),
    ).toEqual([TENANT_A, TENANT_A, TENANT_B].sort());
    expect(calls.filter((call) => call.method === "deletePublic")).toEqual([
      expect.objectContaining({
        method: "deletePublic",
        tenantId: TENANT_A,
        publicPath: withdrawn.public_path,
      }),
    ]);
    expect(db.audits).toHaveLength(4);
    expect(
      db.audits.filter((audit) => audit.payload.outcome === "moved_to_quarantine"),
    ).toHaveLength(3);
    expect(db.audits.find((audit) => audit.mediaId === withdrawn.id)?.payload).toMatchObject({
      outcome: "removed_public_copy",
      publicPath: withdrawn.public_path,
      anonymousGetStatus: 404,
      anonymousAccessible: false,
    });
    expect(check.calls).toHaveLength(4);
  });

  it("is retry-safe when storage moved an object but the database update failed", async () => {
    const pending = mediaRow({
      id: "aa000000-0000-4000-8000-000000000002",
      status: "pending",
    });
    const db = fakeDb([pending]);
    const { storage, calls } = fakeStorage();
    const check = verifier(404);
    db.state.failUpdateOnce = true;
    const first = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
      runId: "retry-run-1",
    });
    expect(first.counts.failed).toBe(1);
    expect(db.rows[0]?.bucket).toBe(PUBLIC);
    expect(db.audits).toHaveLength(0);
    const second = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
      runId: "retry-run-2",
    });
    expect(second.counts).toMatchObject({ movedToQuarantine: 1, failed: 0 });
    expect(db.rows[0]?.bucket).toBe(QUARANTINE);
    expect(db.audits).toHaveLength(1);
    expect(calls.filter((call) => call.method === "quarantineLegacy")).toHaveLength(2);
  });

  it("keeps failed object operations unchanged and retryable", async () => {
    const pending = mediaRow({
      id: "aa000000-0000-4000-8000-000000000002",
      status: "pending",
    });
    const db = fakeDb([pending]);
    const { storage, state, calls } = fakeStorage();
    const check = verifier(404);
    state.failNextMove = true;
    const failed = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
    });
    expect(failed.counts.failed).toBe(1);
    expect(db.rows[0]).toMatchObject({ bucket: PUBLIC, status: "pending" });
    expect(db.audits).toHaveLength(0);
    expect(db.state.writeCount).toBe(0);
    const retried = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
    });
    expect(retried.counts).toMatchObject({ movedToQuarantine: 1, failed: 0 });
    expect(calls.filter((call) => call.method === "quarantineLegacy")).toHaveLength(2);
  });

  it("reports verification failures when anonymous GET remains possible after remediation", async () => {
    const pending = mediaRow({
      id: "aa000000-0000-4000-8000-000000000002",
      status: "pending",
    });
    const db = fakeDb([pending]);
    const { storage } = fakeStorage();
    const check = verifier(200);
    const report = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
    });
    expect(report.counts).toMatchObject({
      movedToQuarantine: 1,
      verificationFailed: 1,
      failed: 0,
    });
    expect(db.audits[0]?.payload).toMatchObject({
      anonymousGetStatus: 200,
      anonymousAccessible: true,
    });
  });

  it("protects already-removed and rejected/withdrawn media from repeat deletion and audit", async () => {
    const withdrawn = mediaRow({
      id: "aa000000-0000-4000-8000-000000000004",
      status: "withdrawn",
    });
    const db = fakeDb([withdrawn]);
    const { storage, calls } = fakeStorage();
    const check = verifier(404);
    const first = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
    });
    expect(first.counts.removedPublicCopy).toBe(1);
    expect(db.audits).toHaveLength(1);
    const second = await remediateLegacyPublicMedia({
      client: db.client,
      mode: "apply",
      publicBucket: PUBLIC,
      quarantineBucket: QUARANTINE,
      storage,
      verifyAnonymousAccess: check.verify,
    });
    expect(second.counts).toMatchObject({ removedPublicCopy: 0, alreadyRemoved: 1 });
    expect(db.audits).toHaveLength(1);
    expect(calls.filter((call) => call.method === "deletePublic")).toHaveLength(1);
  });

  it("requires storage and anonymous verification in apply mode", async () => {
    const db = fakeDb([]);
    await expect(
      remediateLegacyPublicMedia({
        client: db.client,
        mode: "apply",
        publicBucket: PUBLIC,
        quarantineBucket: QUARANTINE,
      }),
    ).rejects.toThrow(/storage/);
    await expect(
      remediateLegacyPublicMedia({
        client: db.client,
        mode: "apply",
        publicBucket: PUBLIC,
        quarantineBucket: QUARANTINE,
        storage: fakeStorage().storage,
      }),
    ).rejects.toThrow(/verification/);
    await expect(
      remediateLegacyPublicMedia({
        client: db.client,
        mode: "dry_run",
        publicBucket: PUBLIC,
        quarantineBucket: PUBLIC,
      }),
    ).rejects.toThrow(/distinct/);
  });
});
