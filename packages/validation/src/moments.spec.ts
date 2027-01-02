import {
  momentsEventCreateSchema,
  momentsEventGallerySchema,
  momentsEventUpdateSchema,
  momentsMediaModerateSchema,
  momentsPublicCompleteSchema,
  momentsPublicUploadIntentSchema,
  momentsUploadGrantCreateSchema,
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
        name: "End before start",
        celebrantOrOrganizer: "Vincent",
        eventDate: "2027-01-03",
        startTime: "22:00",
        endTime: "18:00",
      }).success,
    ).toBe(false);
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
      }).success,
    ).toBe(true);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "short",
        contentType: "image/jpeg",
        byteSize: 1024,
        filename: "photo.jpg",
      }).success,
    ).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/gif",
        byteSize: 1024,
        filename: "photo.gif",
      }).success,
    ).toBe(false);
    expect(
      momentsPublicUploadIntentSchema.safeParse({
        idempotencyKey: "valid-idempotency-key-01",
        contentType: "image/jpeg",
        byteSize: 26 * 1024 * 1024,
        filename: "huge.jpg",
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
});
