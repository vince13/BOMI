import { momentsRetentionConfigFromEnv } from "./moments-retention";

describe("Moments retention configuration", () => {
  it("uses explicit documented defaults", () => {
    expect(momentsRetentionConfigFromEnv({})).toEqual({
      batchSize: 50,
      removedGraceHours: 24,
      sessionGraceHours: 24,
      credentialRetentionDays: 30,
      intervalSeconds: 900,
    });
  });

  it("honours valid environment overrides and rejects out-of-range values", () => {
    expect(
      momentsRetentionConfigFromEnv({
        MOMENTS_RETENTION_PURGE_BATCH_SIZE: "25",
        MOMENTS_REMOVED_MEDIA_GRACE_HOURS: "0",
        MOMENTS_SESSION_PURGE_GRACE_HOURS: "12",
        MOMENTS_EXPIRED_CREDENTIAL_RETENTION_DAYS: "60",
        MOMENTS_RETENTION_INTERVAL_SECONDS: "300",
      }),
    ).toEqual({
      batchSize: 25,
      removedGraceHours: 0,
      sessionGraceHours: 12,
      credentialRetentionDays: 60,
      intervalSeconds: 300,
    });
    expect(
      momentsRetentionConfigFromEnv({
        MOMENTS_RETENTION_PURGE_BATCH_SIZE: "9999",
        MOMENTS_REMOVED_MEDIA_GRACE_HOURS: "-1",
        MOMENTS_SESSION_PURGE_GRACE_HOURS: "abc",
        MOMENTS_EXPIRED_CREDENTIAL_RETENTION_DAYS: "0",
        MOMENTS_RETENTION_INTERVAL_SECONDS: "5",
      }),
    ).toEqual({
      batchSize: 50,
      removedGraceHours: 24,
      sessionGraceHours: 24,
      credentialRetentionDays: 30,
      intervalSeconds: 900,
    });
  });
});
