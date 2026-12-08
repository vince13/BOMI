import { buildR2GetParameters, buildR2PutParameters, readR2Configuration, R2ObjectStorage } from "./r2-object-storage";

const tenant = "11111111-1111-4111-8111-111111111111";
const otherTenant = "22222222-2222-4222-8222-222222222222";

const validRequest = {
  authorisedTenantId: tenant,
  objectKey: `${tenant}/evidence/receipt.pdf`,
  contentType: "application/pdf",
  byteSize: 1200,
  checksumSha256: "abc",
};

describe("R2 upload intents", () => {
  it("accepts a key inside the authorised tenant", () => {
    const parameters = buildR2PutParameters("bomi-evidence-dev", validRequest);
    expect(parameters.key).toBe(validRequest.objectKey);
    expect(parameters.metadata.tenant_id).toBe(tenant);
    expect(parameters.expiresInSeconds).toBe(300);
    expect(parameters).not.toHaveProperty("acl");
  });

  it("refuses a key for a different tenant", () => {
    expect(() =>
      buildR2PutParameters("bomi-evidence-dev", {
        ...validRequest,
        objectKey: `${otherTenant}/invoice.pdf`,
      }),
    ).toThrow(/tenant prefix/);
  });

  it("refuses path traversal, encoding, and malformed keys", () => {
    const keys = [
      `${tenant}/../${otherTenant}/invoice.pdf`,
      `${tenant}/..%2fsecret.pdf`,
      `${tenant}\\secret.pdf`,
      `${tenant}//secret.pdf`,
      `/${tenant}/secret.pdf`,
      `${tenant}/`,
      `${tenant}/evidence/file name.pdf`,
      "not-a-uuid/file.pdf",
    ];
    for (const objectKey of keys) {
      expect(() =>
        buildR2PutParameters("bomi-evidence-dev", {
          ...validRequest,
          authorisedTenantId: objectKey.startsWith(tenant) ? tenant : "not-a-uuid",
          objectKey,
        }),
      ).toThrow(/safe relative path|tenant UUID|tenant prefix/);
    }
  });

  it("rejects an empty bucket, an oversized object, and a long presign", () => {
    expect(() => buildR2PutParameters("  ", validRequest)).toThrow(/bucket/);
    expect(() => buildR2PutParameters("bomi-evidence-dev", { ...validRequest, byteSize: 0 })).toThrow(
      /upload limit/,
    );
    expect(() =>
      buildR2PutParameters("bomi-evidence-dev", { ...validRequest, expiresInSeconds: 901 }),
    ).toThrow(/900/);
  });

  it("signs a private put without making the bucket public", async () => {
    const storage = new R2ObjectStorage({
      bucket: "bomi-evidence-dev",
      presignPut: async (parameters) => {
        expect(parameters.metadata.tenant_id).toBe(tenant);
        expect(parameters).not.toHaveProperty("acl");
        return "https://example.r2.cloudflarestorage.com/signed-put";
      },
      presignGet: async () => "https://example.r2.cloudflarestorage.com/signed-get",
    });
    const intent = await storage.createUploadIntent(validRequest);
    expect(intent.method).toBe("PUT");
    expect(intent.expiresInSeconds).toBeLessThanOrEqual(900);
    expect(intent.url).toContain("signed-put");
    expect("deleteObject" in storage).toBe(false);
  });

  it("signs a private get for an authorised tenant key", async () => {
    const storage = new R2ObjectStorage({
      bucket: "bomi-evidence-dev",
      presignPut: async () => "put",
      presignGet: async (parameters) => {
        expect(parameters.key).toBe(`${tenant}/evidence/receipt.pdf`);
        return "https://example.r2.cloudflarestorage.com/signed-get";
      },
    });
    const intent = await storage.createDownloadIntent({
      authorisedTenantId: tenant,
      objectKey: `${tenant}/evidence/receipt.pdf`,
    });
    expect(intent.url).toContain("signed-get");
    expect(intent.expiresInSeconds).toBeLessThanOrEqual(900);
  });

  it("builds a private read from the stored tenant key", () => {
    const parameters = buildR2GetParameters("bomi-evidence-dev", {
      authorisedTenantId: tenant,
      objectKey: `${tenant}/evidence/receipt.pdf`,
    });
    expect(parameters.key).toBe(`${tenant}/evidence/receipt.pdf`);
    expect(parameters).not.toHaveProperty("acl");
    expect(() =>
      buildR2GetParameters("bomi-evidence-dev", {
        authorisedTenantId: tenant,
        objectKey: `${otherTenant}/evidence/receipt.pdf`,
      }),
    ).toThrow(/tenant prefix/);
  });

  it("fails closed when R2 credentials are absent or incomplete", () => {
    expect(readR2Configuration({})).toEqual({ ok: false, reason: "not_configured" });
    const secret = "super-secret-value";
    const incomplete = readR2Configuration({
      R2_ACCOUNT_ID: "account",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: secret,
      R2_BUCKET: " ",
    });
    expect(incomplete).toEqual({ ok: false, reason: "not_configured" });
    expect(JSON.stringify(incomplete)).not.toContain(secret);
  });
});
