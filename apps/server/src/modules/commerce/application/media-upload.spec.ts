import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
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

const input = {
  businessId: BUSINESS,
  fileName: "dish.jpg",
  contentType: "image/jpeg",
  byteSize: 1200,
  checksumSha256: "a".repeat(64),
};

describe("public commerce media upload intent", () => {
  const originalPublic = process.env.COMMERCE_PUBLIC_MEDIA_BUCKET;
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

  it("refuses to reuse the private evidence bucket", async () => {
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-evidence-dev";
    process.env.R2_BUCKET = "bomi-evidence-dev";
    await expect(createCommerceMediaUploadIntent(client(), input)).rejects.toMatchObject({
      code: "public_media_not_configured",
    });
  });

  it("creates a tenant-prefixed public upload intent without touching evidence storage", async () => {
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
    expect(result.metadata.bucket).toBe("bomi-public-media");
    expect(result.metadata.objectKey).toMatch(
      new RegExp(`^${TENANT}/commerce/[0-9a-f-]{36}\\.png$`),
    );
    expect(result.metadata.publicPath).toMatch(/^commerce\/[0-9a-f-]{36}\.png$/);
    expect(`${TENANT}/${result.metadata.publicPath}`).toBe(result.metadata.objectKey);
    expect(result.upload.method).toBe("PUT");
    expect(result.upload.bucket).toBe("bomi-public-media");
    expect(result.upload.url).toContain("bomi-public-media");
    expect(result.upload.url).not.toContain("bomi-evidence-dev");
  });
});
