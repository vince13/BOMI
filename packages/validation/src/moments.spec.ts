import {
  momentsEventCreateSchema,
  momentsEventGallerySchema,
  momentsEventUpdateSchema,
  momentsMediaModerateSchema,
  momentsPublicCompleteSchema,
  momentsPublicUploadIntentSchema,
  momentsUploadGrantCreateSchema,
  momentsShareGrantCreateSchema,
  momentsRetentionHoldSchema,
  momentsRemovalRequestCreateSchema,
  momentsRemovalResolveSchema,
} from "./moments";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("BOMI Moments validation", () => {
  it("validates event creation, dates, times and slugs", () => {
    expect(
      momentsEventCreateSchema.safeParse({
        installationId: uuid,
        name: "Vincent's Birthday",
        celebrantOrOrganizer: "Vincent",
        categoryCode: "birthday",
        eventDate: "2027-01-03",
        startTime: "18:00",
        endTime: "22:00",
      }).success,
    ).toBe(true);
    expect(
      momentsEventCreateSchema.safeParse({
        installationId: uuid,
        name: "Invalid date",
        celebrantOrOrganizer: "Vincent",
        eventDate: "2027-02-30",
      }).success,
    ).toBe(false);
    expect(
      momentsEventCreateSchema.safeParse({
        installationId: uuid,
        name: "Overnight celebration",
        celebrantOrOrganizer: "Vincent",
        eventDate: "2027-01-03",
        startTime: "20:00",
        endTime: "01:00",
      }).success,
    ).toBe(true);
    expect(
      momentsEventUpdateSchema.safeParse({
        publicSlug: "Not A Slug",
      }).success,
    ).toBe(false);
    expect(momentsEventUpdateSchema.safeParse({}).success).toBe(false);
    expect(momentsEventGallerySchema.safeParse({}).success).toBe(false);
    expect(
      momentsEventGallerySchema.safeParse({ galleryStatus: "published", galleryVisibility: "public" })
        .success,
    ).toBe(true);
  });

  it("validates guest upload intents, completion checksums and limits", () => {
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/jpeg",
        byteSize: 1024,
        filename: "photo.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      }).success,
    ).toBe(true);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "short",
        contentType: "image/jpeg",
        byteSize: 1024,
        filename: "photo.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      }).success,
    ).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/gif",
        byteSize: 1024,
        filename: "photo.gif",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      }).success,
    ).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/jpeg",
        byteSize: 26 * 1024 * 1024,
        filename: "huge.jpg",
        consentAccepted: true,
        consentNoticeVersion: "2027-01-02.v1",
      }).success,
    ).toBe(false);
    expect(momentsPublicCompleteSchema.safeParse({}).success).toBe(true);
    expect(
      momentsPublicCompleteSchema.safeParse({ checksumSha256: "not-a-checksum" }).success,
    ).toBe(false);
  });

  it("validates moderation and upload-grant payloads", () => {
    expect(momentsMediaModerateSchema.safeParse({ decision: "approve" }).success).toBe(true);
    expect(
      momentsMediaModerateSchema.safeParse({ decision: "approve", reason: "Looks good" }).success,
    ).toBe(true);
    expect(momentsMediaModerateSchema.safeParse({ decision: "delete" }).success).toBe(false);
    expect(momentsUploadGrantCreateSchema.parse({})).toEqual({ expiresInHours: 72 });
    expect(
      momentsUploadGrantCreateSchema.safeParse({ expiresInHours: 1000 }).success,
    ).toBe(false);
  });

  it("validates WP05 sharing, retention, consent and removal schemas", () => {
    expect(
      momentsShareGrantCreateSchema.safeParse({
        purpose: "gallery_download",
        label: "For the celebrant",
        expiresInHours: 48,
      }).success,
    ).toBe(true);
    expect(momentsShareGrantCreateSchema.parse({ purpose: "gallery_view" })).toEqual({
      purpose: "gallery_view",
      expiresInHours: 72,
    });
    expect(momentsShareGrantCreateSchema.safeParse({ purpose: "admin" }).success).toBe(false);
    expect(momentsShareGrantCreateSchema.safeParse({ purpose: "gallery_view", expiresInHours: 721 }).success).toBe(false);
    expect(momentsRetentionHoldSchema.safeParse({ hold: true }).success).toBe(false);
    expect(momentsRetentionHoldSchema.safeParse({ hold: true, reason: "Legal hold" }).success).toBe(true);
    expect(momentsRetentionHoldSchema.safeParse({ hold: false }).success).toBe(true);
    expect(
      momentsRemovalRequestCreateSchema.safeParse({
        eventSlug: "alpha-gala",
        mediaReference: "MOM-A1A1A1A1A1",
        reason: "privacy",
        details: "Please remove this photo of me.",
      }).success,
    ).toBe(true);
    expect(
      momentsRemovalRequestCreateSchema.safeParse({
        eventSlug: "alpha-gala",
        mediaReference: "bad-reference",
        reason: "privacy",
        details: "Please remove this photo of me.",
      }).success,
    ).toBe(false);
    expect(
      momentsRemovalResolveSchema.safeParse({ decision: "remove_media", note: "Confirmed request" }).success,
    ).toBe(true);
    expect(momentsRemovalResolveSchema.safeParse({ decision: "delete" }).success).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/jpeg",
        byteSize: 1024,
        filename: "photo.jpg",
      }).success,
    ).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/jpeg",
        byteSize: 1024,
        filename: "photo.jpg",
        consentAccepted: false,
        consentNoticeVersion: "2027-01-02.v1",
      }).success,
    ).toBe(false);
  });
});
