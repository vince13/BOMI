import { buildR2PutParameters, readR2Configuration, R2ObjectStorage } from "./r2-object-storage";

const tenant = "11111111-1111-4111-8111-111111111111";

describe("R2 upload intents", () => {
  it("refuses an object key outside the authorised tenant prefix", () => {
    expect(() =>
      buildR2PutParameters("bomi-evidence-dev", {
        tenantId: tenant,
        objectKey: "other-tenant/invoice.pdf",
        contentType: "application/pdf",
        byteSize: 1200,
        checksumSha256: "abc",
      }),
    ).toThrow(/tenant prefix/);
  });

  it("signs a private put without making the bucket public", async () => {
    const storage = new R2ObjectStorage({
      bucket: "bomi-evidence-dev",
      presign: async (parameters) => {
        expect(parameters.metadata.tenant_id).toBe(tenant);
        expect(parameters).not.toHaveProperty("acl");
        return "https://example.r2.cloudflarestorage.com/signed";
      },
    });
    const intent = await storage.createUploadIntent({
      tenantId: tenant,
      objectKey: `${tenant}/evidence/receipt.pdf`,
      contentType: "application/pdf",
      byteSize: 1200,
      checksumSha256: "abc",
    });
    expect(intent.method).toBe("PUT");
    expect(intent.expiresInSeconds).toBeLessThanOrEqual(900);
    expect(intent.url).toContain("signed");
  });

  it("fails closed when R2 credentials are absent", () => {
    expect(readR2Configuration({})).toEqual({ ok: false, reason: "not_configured" });
  });
});
