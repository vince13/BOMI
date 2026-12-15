import {
  DEFAULT_MEDIA_MAINTENANCE_CONNECT_TIMEOUT_MS,
  DEFAULT_MEDIA_MAINTENANCE_QUERY_TIMEOUT_MS,
  mediaMaintenanceDatabaseTimeouts,
} from "./media-maintenance-database-pool";

describe("media maintenance database timeout configuration", () => {
  it("uses bounded safe defaults and falls back for invalid timeout values", () => {
    expect(mediaMaintenanceDatabaseTimeouts({})).toEqual({
      connectTimeoutMs: DEFAULT_MEDIA_MAINTENANCE_CONNECT_TIMEOUT_MS,
      queryTimeoutMs: DEFAULT_MEDIA_MAINTENANCE_QUERY_TIMEOUT_MS,
    });
    expect(
      mediaMaintenanceDatabaseTimeouts({
        MEDIA_MAINTENANCE_DB_CONNECT_TIMEOUT_MS: "5000",
        MEDIA_MAINTENANCE_DB_QUERY_TIMEOUT_MS: "15000",
      }),
    ).toEqual({ connectTimeoutMs: 5000, queryTimeoutMs: 15000 });
    for (const invalid of ["", "abc", "0", "-1", "1.5", "999999999"]) {
      expect(
        mediaMaintenanceDatabaseTimeouts({
          MEDIA_MAINTENANCE_DB_CONNECT_TIMEOUT_MS: invalid,
          MEDIA_MAINTENANCE_DB_QUERY_TIMEOUT_MS: invalid,
        }),
      ).toEqual({
        connectTimeoutMs: DEFAULT_MEDIA_MAINTENANCE_CONNECT_TIMEOUT_MS,
        queryTimeoutMs: DEFAULT_MEDIA_MAINTENANCE_QUERY_TIMEOUT_MS,
      });
    }
  });
});
