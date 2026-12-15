import {
  createR2MediaStorageFromEnv,
  isManagedPublicPath,
  isPublicCommerceObjectKey,
  isQuarantineObjectKey,
  MediaObjectMissingError,
  plannedPublicPathForQuarantineKey,
  readCommerceMediaStorageConfiguration,
  R2MediaStorage,
} from "./r2-media-storage";

const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT = "22222222-2222-4222-8222-222222222222";
const UUID = "33333333-3333-4333-8333-333333333333";
const QUARANTINE = "bomi-evidence-dev";
const PUBLIC = "bomi-public-media";

function storage(
  options: {
    headObject?: (input: { bucket: string; key: string }) => Promise<{
      contentType: string | null;
      contentLength: number | null;
    }>;
  } = {},
) {
  const calls: Array<{ operation: string; input: unknown }> = [];
  const instance = new R2MediaStorage({
    quarantineBucket: QUARANTINE,
    publicBucket: PUBLIC,
    presignPut: async (bucket, parameters) => {
      calls.push({ operation: "presignPut", input: { bucket, parameters } });
      return `https://example.r2/${bucket}/${parameters.key}`;
    },
    presignGet: async (bucket, parameters) => {
      calls.push({ operation: "presignGet", input: { bucket, parameters } });
      return `https://example.r2/${bucket}/${parameters.key}?signed=get`;
    },
    headObject: async (input) => {
      calls.push({ operation: "headObject", input });
      if (options.headObject) return options.headObject(input);
      return { contentType: "image/jpeg", contentLength: 1234 };
    },
    copyObject: async (input) => {
      calls.push({ operation: "copyObject", input });
    },
    deleteObject: async (input) => {
      calls.push({ operation: "deleteObject", input });
    },
  });
  return { instance, calls };
}

describe("R2 media quarantine and public storage", () => {
  it("requires distinct public and quarantine buckets with credentials", () => {
    expect(readCommerceMediaStorageConfiguration({})).toEqual({
      ok: false,
      reason: "not_configured",
    });
    expect(
      readCommerceMediaStorageConfiguration({
        R2_ACCOUNT_ID: "account",
        R2_ACCESS_KEY_ID: "access",
        R2_SECRET_ACCESS_KEY: "secret",
        R2_BUCKET: QUARANTINE,
        COMMERCE_PUBLIC_MEDIA_BUCKET: QUARANTINE,
      }),
    ).toEqual({ ok: false, reason: "not_configured" });
    const configured = readCommerceMediaStorageConfiguration({
      R2_ACCOUNT_ID: "account",
      R2_ACCESS_KEY_ID: "access",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET: QUARANTINE,
      COMMERCE_PUBLIC_MEDIA_BUCKET: PUBLIC,
    });
    expect(configured).toMatchObject({
      ok: true,
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
    });
    const dedicated = readCommerceMediaStorageConfiguration({
      R2_ACCOUNT_ID: "account",
      R2_ACCESS_KEY_ID: "access",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET: QUARANTINE,
      COMMERCE_MEDIA_QUARANTINE_BUCKET: "bomi-media-quarantine",
      COMMERCE_PUBLIC_MEDIA_BUCKET: PUBLIC,
    });
    expect(dedicated).toMatchObject({ ok: true, quarantineBucket: "bomi-media-quarantine" });
  });

  it("validates tenant-scoped media keys and planned public paths", () => {
    const quarantineKey = `${TENANT}/commerce-quarantine/${UUID}.jpg`;
    const publicPath = `commerce/${UUID}.jpg`;
    expect(isQuarantineObjectKey(TENANT, quarantineKey)).toBe(true);
    expect(isQuarantineObjectKey(OTHER_TENANT, quarantineKey)).toBe(false);
    expect(isQuarantineObjectKey(TENANT, `${TENANT}/evidence/${UUID}.jpg`)).toBe(false);
    expect(isQuarantineObjectKey(TENANT, `${TENANT}/commerce/${UUID}.jpg`)).toBe(false);
    expect(plannedPublicPathForQuarantineKey(TENANT, quarantineKey)).toBe(publicPath);
    expect(isManagedPublicPath(publicPath)).toBe(true);
    expect(isManagedPublicPath("evidence/secret.jpg")).toBe(false);
    expect(isPublicCommerceObjectKey(TENANT, `${TENANT}/${publicPath}`)).toBe(true);
    expect(isPublicCommerceObjectKey(TENANT, `${OTHER_TENANT}/${publicPath}`)).toBe(false);
  });

  it("creates upload intents only in quarantine with content metadata", async () => {
    const { instance, calls } = storage();
    const key = `${TENANT}/commerce-quarantine/${UUID}.png`;
    const intent = await instance.createQuarantineUpload({
      authorisedTenantId: TENANT,
      objectKey: key,
      contentType: "image/png",
      byteSize: 1234,
      checksumSha256: "a".repeat(64),
    });
    expect(intent.bucket).toBe(QUARANTINE);
    expect(intent.objectKey).toBe(key);
    expect(intent.headers).toEqual({ "content-type": "image/png" });
    expect(calls[0]).toMatchObject({ operation: "presignPut", input: { bucket: QUARANTINE } });
    await expect(
      instance.createQuarantineUpload({
        authorisedTenantId: OTHER_TENANT,
        objectKey: key,
        contentType: "image/png",
        byteSize: 1234,
        checksumSha256: "a".repeat(64),
      }),
    ).rejects.toThrow();
  });

  it("publishes by copying from quarantine to the public bucket and verifying the copy", async () => {
    const { instance, calls } = storage();
    const key = `${TENANT}/commerce-quarantine/${UUID}.jpg`;
    const publicPath = `commerce/${UUID}.jpg`;
    const result = await instance.publishObject({
      authorisedTenantId: TENANT,
      sourceBucket: QUARANTINE,
      sourceKey: key,
      publicPath,
      expectedContentType: "image/jpeg",
      expectedByteSize: 1234,
    });
    expect(result).toEqual({
      bucket: PUBLIC,
      objectKey: `${TENANT}/${publicPath}`,
    });
    expect(calls.map((call) => call.operation)).toEqual(["headObject", "copyObject", "headObject"]);
    expect(calls[1]?.input).toEqual({
      sourceBucket: QUARANTINE,
      sourceKey: key,
      destinationBucket: PUBLIC,
      destinationKey: `${TENANT}/${publicPath}`,
    });
  });

  it("refuses invalid publication paths, non-images and metadata mismatches", async () => {
    const { instance } = storage({
      headObject: async (input) =>
        input.bucket === QUARANTINE
          ? { contentType: "application/pdf", contentLength: 10 }
          : { contentType: "image/jpeg", contentLength: 10 },
    });
    await expect(
      instance.publishObject({
        authorisedTenantId: TENANT,
        sourceBucket: QUARANTINE,
        sourceKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: `commerce/${UUID}.jpg`,
      }),
    ).rejects.toThrow(/not an allowed image type/);
    await expect(
      instance.publishObject({
        authorisedTenantId: TENANT,
        sourceBucket: QUARANTINE,
        sourceKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: "evidence/secret.jpg",
      }),
    ).rejects.toThrow(/target path/);
    const mismatched = storage({
      headObject: async () => ({ contentType: "image/jpeg", contentLength: 99 }),
    });
    await expect(
      mismatched.instance.publishObject({
        authorisedTenantId: TENANT,
        sourceBucket: QUARANTINE,
        sourceKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: `commerce/${UUID}.jpg`,
        expectedByteSize: 1234,
      }),
    ).rejects.toThrow(/size does not match/);
    await expect(
      mismatched.instance.publishObject({
        authorisedTenantId: TENANT,
        sourceBucket: QUARANTINE,
        sourceKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: `commerce/${UUID}.jpg`,
        expectedContentType: "image/png",
      }),
    ).rejects.toThrow(/content type does not match/);
  });

  it("cleans failed destination proof by deleting the partial public object", async () => {
    const calls: string[] = [];
    const instance = new R2MediaStorage({
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
      presignPut: async () => "put",
      presignGet: async () => "get",
      headObject: async ({ bucket }) => {
        calls.push(`head:${bucket}`);
        if (bucket === PUBLIC) throw new Error("missing");
        return { contentType: "image/jpeg", contentLength: 1234 };
      },
      copyObject: async () => {
        calls.push("copy");
      },
      deleteObject: async ({ bucket }) => {
        calls.push(`delete:${bucket}`);
      },
    });
    await expect(
      instance.publishObject({
        authorisedTenantId: TENANT,
        sourceBucket: QUARANTINE,
        sourceKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        publicPath: `commerce/${UUID}.jpg`,
      }),
    ).rejects.toThrow(/could not be verified/);
    expect(calls).toEqual([
      "head:bomi-evidence-dev",
      "copy",
      "head:bomi-public-media",
      "delete:bomi-public-media",
    ]);
  });

  it("only allows preview/delete of quarantine keys and managed public keys", async () => {
    const { instance, calls } = storage();
    const key = `${TENANT}/commerce-quarantine/${UUID}.jpg`;
    const download = await instance.createQuarantineDownload({
      authorisedTenantId: TENANT,
      objectKey: key,
      expiresInSeconds: 300,
    });
    expect(download.bucket).toBe(QUARANTINE);
    expect(download.url).toContain("signed=get");
    await expect(
      instance.createQuarantineDownload({
        authorisedTenantId: OTHER_TENANT,
        objectKey: key,
      }),
    ).rejects.toThrow();
    await expect(
      instance.deleteQuarantineObject({
        authorisedTenantId: TENANT,
        objectKey: `${TENANT}/evidence/private.pdf`,
      }),
    ).rejects.toThrow();
    await instance.deleteQuarantineObject({ authorisedTenantId: TENANT, objectKey: key });
    await instance.deletePublicObject({
      authorisedTenantId: TENANT,
      publicPath: `commerce/${UUID}.jpg`,
    });
    expect(calls.filter((call) => call.operation === "deleteObject")).toHaveLength(2);
  });

  it("moves a legacy public media object into private quarantine and deletes the public copy", async () => {
    const calls: Array<{ operation: string; input: unknown }> = [];
    const instance = new R2MediaStorage({
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
      presignPut: async () => "put",
      presignGet: async () => "get",
      headObject: async (input) => {
        calls.push({ operation: "headObject", input });
        return { contentType: "image/jpeg", contentLength: 1234 };
      },
      copyObject: async (input) => {
        calls.push({ operation: "copyObject", input });
      },
      deleteObject: async (input) => {
        calls.push({ operation: "deleteObject", input });
      },
    });
    const result = await instance.quarantineLegacyPublicObject({
      authorisedTenantId: TENANT,
      publicPath: `commerce/${UUID}.jpg`,
      expectedContentType: "image/jpeg",
      expectedByteSize: 1234,
    });
    expect(result).toEqual({
      bucket: QUARANTINE,
      objectKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
      outcome: "moved",
    });
    expect(calls).toEqual([
      {
        operation: "headObject",
        input: { bucket: PUBLIC, key: `${TENANT}/commerce/${UUID}.jpg` },
      },
      {
        operation: "copyObject",
        input: {
          sourceBucket: PUBLIC,
          sourceKey: `${TENANT}/commerce/${UUID}.jpg`,
          destinationBucket: QUARANTINE,
          destinationKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
        },
      },
      {
        operation: "headObject",
        input: { bucket: QUARANTINE, key: `${TENANT}/commerce-quarantine/${UUID}.jpg` },
      },
      {
        operation: "deleteObject",
        input: { bucket: PUBLIC, key: `${TENANT}/commerce/${UUID}.jpg` },
      },
    ]);
  });

  it("recognises an already-quarantined legacy object without copying again", async () => {
    const calls: Array<{ operation: string; input: unknown }> = [];
    const instance = new R2MediaStorage({
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
      presignPut: async () => "put",
      presignGet: async () => "get",
      headObject: async (input) => {
        calls.push({ operation: "headObject", input });
        if (input.bucket === PUBLIC) throw new Error("missing");
        return { contentType: "image/jpeg", contentLength: 1234 };
      },
      copyObject: async (input) => {
        calls.push({ operation: "copyObject", input });
      },
      deleteObject: async (input) => {
        calls.push({ operation: "deleteObject", input });
      },
    });
    const result = await instance.quarantineLegacyPublicObject({
      authorisedTenantId: TENANT,
      publicPath: `commerce/${UUID}.jpg`,
    });
    expect(result).toEqual({
      bucket: QUARANTINE,
      objectKey: `${TENANT}/commerce-quarantine/${UUID}.jpg`,
      outcome: "already_quarantined",
    });
    expect(calls.map((call) => call.operation)).toEqual(["headObject", "headObject"]);
  });

  it("fails legacy remediation when neither public nor quarantine object exists or path is unsafe", async () => {
    const calls: string[] = [];
    const instance = new R2MediaStorage({
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
      presignPut: async () => "put",
      presignGet: async () => "get",
      headObject: async () => {
        throw new Error("missing");
      },
      copyObject: async () => {
        calls.push("copy");
      },
      deleteObject: async () => {
        calls.push("delete");
      },
    });
    await expect(
      instance.quarantineLegacyPublicObject({
        authorisedTenantId: TENANT,
        publicPath: `commerce/${UUID}.jpg`,
      }),
    ).rejects.toBeInstanceOf(MediaObjectMissingError);
    await expect(
      instance.quarantineLegacyPublicObject({
        authorisedTenantId: TENANT,
        publicPath: "../evidence/secret.jpg",
      }),
    ).rejects.toThrow(/path/);
    expect(calls).toEqual([]);
  });

  it("lists objects across paginated bucket results and respects maxObjects/truncated", async () => {
    const calls: Array<{ bucket: string; prefix?: string; continuationToken?: string }> = [];
    const instance = new R2MediaStorage({
      quarantineBucket: QUARANTINE,
      publicBucket: PUBLIC,
      presignPut: async () => "put",
      presignGet: async () => "get",
      headObject: async () => ({ contentType: "image/jpeg", contentLength: 1 }),
      copyObject: async () => undefined,
      deleteObject: async () => undefined,
      listObjects: async (input) => {
        calls.push(input);
        if (!input.continuationToken) {
          return {
            objects: [
              {
                key: `${TENANT}/commerce/11111111-1111-4111-8111-111111111111.jpg`,
                size: 10,
                lastModified: null,
              },
            ],
            nextContinuationToken: "page-2",
          };
        }
        return {
          objects: [
            {
              key: `${TENANT}/commerce/22222222-2222-4222-8222-222222222222.jpg`,
              size: 20,
              lastModified: null,
            },
          ],
        };
      },
    });
    const all = await instance.listObjects({ bucket: "public", maxObjects: 10 });
    expect(all).toEqual({
      objects: [
        {
          key: `${TENANT}/commerce/11111111-1111-4111-8111-111111111111.jpg`,
          size: 10,
          lastModified: null,
        },
        {
          key: `${TENANT}/commerce/22222222-2222-4222-8222-222222222222.jpg`,
          size: 20,
          lastModified: null,
        },
      ],
      truncated: false,
    });
    const capped = await instance.listObjects({
      bucket: "quarantine",
      prefix: `${TENANT}/commerce-quarantine/`,
      maxObjects: 1,
    });
    expect(capped).toEqual({
      objects: [
        {
          key: `${TENANT}/commerce/11111111-1111-4111-8111-111111111111.jpg`,
          size: 10,
          lastModified: null,
        },
      ],
      truncated: true,
    });
    expect(calls.map((call) => call.bucket)).toContain(PUBLIC);
    expect(calls.map((call) => call.bucket)).toContain(QUARANTINE);
    expect(calls.some((call) => call.prefix === `${TENANT}/commerce-quarantine/`)).toBe(true);
  });

  it("factory fails closed without credentials", () => {
    expect(createR2MediaStorageFromEnv({})).toEqual({ ok: false, reason: "not_configured" });
  });
});
