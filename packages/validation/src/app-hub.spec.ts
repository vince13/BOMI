import {
  appChannelCapabilitiesUpdateSchema,
  appChannelRegisterSchema,
  appConfigSchemaForRef,
  appInstallationConfigUpdateSchema,
  appInstallationCreateSchema,
  appInstallationUpgradeSchema,
  appPlacementConfigUpdateSchema,
  appPlacementCreateSchema,
  MOMENTS_APP_CONFIG_SCHEMA_REF,
  momentsAppConfigV1Schema,
  placementInternalConfigSchema,
  placementPublicConfigSchemaForType,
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

describe("App Hub WP02 channel and placement validation", () => {
  it("validates placement public config strictly by placement type", () => {
    const dedicated = placementPublicConfigSchemaForType("dedicated_page");
    expect(
      dedicated.safeParse({
        path: "/events",
        title: "Events",
        description: "Guest galleries and uploads",
      }).success,
    ).toBe(true);
    expect(dedicated.safeParse({ path: "https://evil.example", title: "Events" }).success).toBe(
      false,
    );
    expect(dedicated.safeParse({ path: "/../secret", title: "Events" }).success).toBe(false);
    expect(
      dedicated.safeParse({ path: "/events", title: "Events", unexpected: true }).success,
    ).toBe(false);

    const navigation = placementPublicConfigSchemaForType("navigation_item");
    expect(navigation.parse({ label: "Events", href: "/events" })).toEqual({
      label: "Events",
      href: "/events",
      position: 100,
    });
    expect(
      placementPublicConfigSchemaForType("contextual_action").safeParse({
        actionKey: "upload_entry",
        label: "Upload photos",
      }).success,
    ).toBe(true);
  });

  it("rejects internal configuration keys that look like secrets", () => {
    expect(
      placementInternalConfigSchema.safeParse({
        internalNote: "operator only",
        cacheSeconds: 30,
      }).success,
    ).toBe(true);
    expect(
      placementInternalConfigSchema.safeParse({
        apiSecret: "must-not-store",
      }).success,
    ).toBe(false);
    expect(
      placementInternalConfigSchema.safeParse({
        cacheSeconds: 999999,
      }).success,
    ).toBe(false);
  });

  it("validates channel and placement request payloads", () => {
    expect(
      appChannelRegisterSchema.safeParse({
        businessId,
        storefrontId: businessId,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page", "navigation_item"],
      }).success,
    ).toBe(true);
    expect(
      appChannelRegisterSchema.safeParse({
        businessId,
        storefrontId: businessId,
        adapterCode: "dsams_nextjs",
        supportedPlacementTypes: ["dedicated_page", "dedicated_page"],
      }).success,
    ).toBe(false);
    expect(
      appChannelCapabilitiesUpdateSchema.safeParse({ supportedPlacementTypes: [] }).success,
    ).toBe(false);
    expect(
      appPlacementCreateSchema.safeParse({
        installationId: businessId,
        channelId: businessId,
        placementType: "dedicated_page",
        name: "Events page",
      }).success,
    ).toBe(true);
    expect(
      appPlacementCreateSchema.safeParse({
        installationId: businessId,
        channelId: businessId,
        placementType: "dedicated_page",
        name: "Events page",
        internalConfig: { internalNote: "without public config" },
      }).success,
    ).toBe(false);
    expect(
      appPlacementConfigUpdateSchema.safeParse({
        publicConfig: { path: "/events", title: "Events" },
        internalConfig: {},
      }).success,
    ).toBe(true);
  });
});
