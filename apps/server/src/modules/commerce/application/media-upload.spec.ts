import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { R2MediaStorage } from "../../../infrastructure/storage/r2-media-storage";
import type { CommerceMediaUploadIntentInput } from "@bomi/validation";
import { createCommerceMediaUploadIntent } from "./media-upload";

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";

function client(): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      _params?: readonly unknown[],
    ) {
      if (sql.includes("commerce_permission_grants")) {
        return { rows: [{ allowed: true }] as unknown as Row[] };
      }
      if (sql.includes("current_tenant_id")) {
        return { rows: [{ tenant: TENANT }] as unknown as Row[] };
      }
      return { rows: [] as Row[] };
    },
  };
}

function fakeStorage(quarantineBucket = "bomi-evidence-dev", publicBucket = "bomi-public-media") {
  const calls: Array<{ bucket: string; key: string }> = [];
  const storage = new R2MediaStorage({
    quarantineBucket,
    publicBucket,
    presignPut: async (bucket, parameters) => {
      calls.push({ bucket, key: parameters.key });
      return `https://example.r2.cloudflarestorage.com/${bucket}/${parameters.key}?signed=put`;
    },
    presignGet: async () => "signed-get",
    headObject: async () => ({ contentType: "image/jpeg", contentLength: 1200 }),
    copyObject: async () => undefined,
    deleteObject: async () => undefined,
  });
  return { storage, calls };
}

const input: CommerceMediaUploadIntentInput = {
  businessId: BUSINESS,
  fileName: "dish.jpg",
  contentType: "image/jpeg",
  byteSize: 1200,
  checksumSha256: "a".repeat(64),
};

describe("public commerce media upload intent", () => {
  const originalPublic = process.env.COMMERCE_PUBLIC_MEDIA_BUCKET;
  const originalQuarantine = process.env.COMMERCE_MEDIA_QUARANTINE_BUCKET;
  const originalEvidence = process.env.R2_BUCKET;
  const originalAccount = process.env.R2_ACCOUNT_ID;
  const originalAccess = process.env.R2_ACCESS_KEY_ID;
  const originalSecret = process.env.R2_SECRET_ACCESS_KEY;
  const restore = (key: string, value: string | undefined) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };

  afterEach(() => {
    restore("COMMERCE_PUBLIC_MEDIA_BUCKET", originalPublic);
    restore("COMMERCE_MEDIA_QUARANTINE_BUCKET", originalQuarantine);
    restore("R2_BUCKET", originalEvidence);
    restore("R2_ACCOUNT_ID", originalAccount);
    restore("R2_ACCESS_KEY_ID", originalAccess);
    restore("R2_SECRET_ACCESS_KEY", originalSecret);
  });

  it("fails closed when no public media bucket is configured", async () => {
    delete process.env.COMMERCE_PUBLIC_MEDIA_BUCKET;
    process.env.R2_BUCKET = "bomi-evidence-dev";
    await expect(createCommerceMediaUploadIntent(client(), input)).rejects.toMatchObject({
      code: "public_media_not_configured",
    });
  });

  it("refuses to reuse the private evidence bucket as the public bucket", async () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-evidence-dev";
    process.env.R2_BUCKET = "bomi-evidence-dev";
    await expect(createCommerceMediaUploadIntent(client(), input)).rejects.toMatchObject({
      code: "public_media_not_configured",
    });
  });

  it("creates a tenant-prefixed private quarantine upload intent, never the public bucket", async () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-public-media";
    process.env.R2_BUCKET = "bomi-evidence-dev";
    process.env.R2_ACCOUNT_ID = "test-account";
    process.env.R2_ACCESS_KEY_ID = "test-access";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret";
    const result = await createCommerceMediaUploadIntent(client(), {
      ...input,
      fileName: "dish.png",
      contentType: "image/png",
    });
    expect(result.metadata.bucket).toBe("bomi-evidence-dev");
    expect(result.metadata.objectKey).toMatch(
      new RegExp(`^${TENANT}/commerce-quarantine/[0-9a-f-]{36}\\.png$`),
    );
    expect(result.metadata.publicPath).toMatch(/^commerce\/[0-9a-f-]{36}\.png$/);
    expect(result.metadata.quarantine).toBe(true);
    expect(result.metadata.approvalRequired).toBe(true);
    expect(result.upload.method).toBe("PUT");
    expect(result.upload.bucket).toBe("bomi-evidence-dev");
    expect(result.upload.url).toContain("bomi-evidence-dev");
    expect(result.upload.url).not.toContain("bomi-public-media");
  });

  it("supports a dedicated private quarantine bucket distinct from the public bucket", async () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-public-media";
    process.env.R2_BUCKET = "bomi-evidence-dev";
    process.env.COMMERCE_MEDIA_QUARANTINE_BUCKET = "bomi-media-quarantine";
    process.env.R2_ACCOUNT_ID = "test-account";
    process.env.R2_ACCESS_KEY_ID = "test-access";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret";
    const result = await createCommerceMediaUploadIntent(client(), input);
    expect(result.metadata.bucket).toBe("bomi-media-quarantine");
    expect(result.upload.bucket).toBe("bomi-media-quarantine");
    expect(result.upload.url).not.toContain("bomi-public-media");
  });

  it("never presigns into the public media bucket", async () => {
    const { storage, calls } = fakeStorage();
    const result = await createCommerceMediaUploadIntent(client(), input, storage);
    expect(calls).toHaveLength(1);
    expect(calls[0].bucket).toBe("bomi-evidence-dev");
    expect(result.upload.bucket).toBe("bomi-evidence-dev");
    expect(result.metadata.publicPath).toMatch(/^commerce\//);
  });
});
