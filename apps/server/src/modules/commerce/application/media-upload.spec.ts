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

  afterEach(() => {
    if (originalPublic === undefined) delete process.env.COMMERCE_PUBLIC_MEDIA_BUCKET;
    else process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = originalPublic;
    if (originalEvidence === undefined) delete process.env.R2_BUCKET;
    else process.env.R2_BUCKET = originalEvidence;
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
});
