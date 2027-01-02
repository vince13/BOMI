import {
  appConfigSchemaForRef,
  appInstallationConfigUpdateSchema,
  appInstallationCreateSchema,
  appInstallationUpgradeSchema,
  MOMENTS_APP_CONFIG_SCHEMA_REF,
  momentsAppConfigV1Schema,
} from "./app-hub";

const businessId = "11111111-1111-4111-8111-111111111111";

describe("App Hub validation", () => {
  it("applies typed defaults to the v1 Moments configuration", () => {
    const parsed = momentsAppConfigV1Schema.parse({});
    expect(parsed).toEqual({
      defaultGalleryVisibility: "restricted",
      uploadMaxBytes: 10 * 1024 * 1024,
      allowedImageTypes: ["image/jpeg", "image/png", "image/webp"],
      guestUploadsEnabledByDefault: true,
      retentionDays: 90,
    });
    expect(appConfigSchemaForRef(MOMENTS_APP_CONFIG_SCHEMA_REF)).toBeTruthy();
    expect(appConfigSchemaForRef("bomi.moments.config.unknown")).toBeNull();
  });

  it("rejects unknown keys, secrets and out-of-range upload limits", () => {
    expect(
      momentsAppConfigV1Schema.safeParse({
        uploadMaxBytes: 26 * 1024 * 1024,
      }).success,
    ).toBe(false);
    expect(
      momentsAppConfigV1Schema.safeParse({
        defaultGalleryVisibility: "public",
        apiSecret: "must-not-be-stored-in-ordinary-config",
      }).success,
    ).toBe(false);
    expect(
      momentsAppConfigV1Schema.safeParse({
        allowedImageTypes: [],
      }).success,
    ).toBe(false);
    expect(
      momentsAppConfigV1Schema.safeParse({
        allowedImageTypes: ["image/jpeg", "image/jpeg"],
      }).success,
    ).toBe(false);
  });

  it("validates install, configuration and upgrade payloads strictly", () => {
    expect(
      appInstallationCreateSchema.safeParse({
        businessId,
        appKey: "bomi.moments",
      }).success,
    ).toBe(true);
    expect(
      appInstallationCreateSchema.safeParse({
        businessId,
        appKey: "BOMI Moments",
      }).success,
    ).toBe(false);
    expect(
      appInstallationCreateSchema.safeParse({
        businessId,
        appKey: "bomi.moments",
        unexpected: true,
      }).success,
    ).toBe(false);
    expect(
      appInstallationConfigUpdateSchema.safeParse({ config: { retentionDays: 30 } }).success,
    ).toBe(true);
    expect(appInstallationConfigUpdateSchema.safeParse({ config: [] }).success).toBe(false);
    expect(
      appInstallationUpgradeSchema.safeParse({ version: "1.1.0", config: {} }).success,
    ).toBe(true);
    expect(appInstallationUpgradeSchema.safeParse({ version: "latest" }).success).toBe(false);
  });
});
