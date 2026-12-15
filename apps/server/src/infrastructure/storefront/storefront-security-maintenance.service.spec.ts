import { StorefrontSecurityMaintenanceService } from "./storefront-security-maintenance.service";

function fakeAppDatabase() {
  const queries: string[] = [];
  const releases: Array<boolean> = [];
  const database = {
    async acquire() {
      const connection = {
        client: {
          query: jest.fn(async (sql: string) => {
            const normalized = sql.replace(/\s+/g, " ").trim();
            queries.push(`app:${normalized}`);
            if (normalized.includes("storefront_security_cleanup")) {
              return {
                rows: [{ deleted_nonces: 0, deleted_rate_limits: 0, deleted_auth_events: 0 }],
              };
            }
            return { rows: [] };
          }),
        },
        release: jest.fn((destroy: boolean) => {
          releases.push(destroy);
        }),
      };
      return connection;
    },
  };
  return { database, queries, releases };
}

function fakeMaintenanceDatabase(
  options: { configured?: boolean; missingMigration?: boolean } = {},
) {
  const queries: string[] = [];
  const releases: Array<boolean> = [];
  const database = {
    isConfigured: () => options.configured !== false,
    async acquire() {
      const connection = {
        client: {
          query: jest.fn(async (sql: string) => {
            const normalized = sql.replace(/\s+/g, " ").trim();
            queries.push(`maintenance:${normalized}`);
            if (
              options.missingMigration &&
              normalized.includes("storefront_media_quarantine_candidates")
            ) {
              const error = new Error(
                "function bomi.storefront_media_quarantine_candidates(integer) does not exist",
              );
              (error as Error & { code?: string }).code = "42883";
              throw error;
            }
            if (normalized.includes("storefront_media_quarantine_candidates")) {
              return { rows: [] };
            }
            return { rows: [] };
          }),
        },
        release: jest.fn((destroy: boolean) => {
          releases.push(destroy);
        }),
      };
      return connection;
    },
  };
  return { database, queries, releases };
}

describe("storefront security maintenance media cleanup integration", () => {
  const original = { ...process.env };
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.COMMERCE_PUBLIC_MEDIA_BUCKET = "bomi-public-media";
    process.env.R2_BUCKET = "bomi-evidence-dev";
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "access";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = { ...original };
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("uses the dedicated maintenance role and degrades safely when migration 0035 is not applied", async () => {
    const app = fakeAppDatabase();
    const maintenance = fakeMaintenanceDatabase({ configured: true, missingMigration: true });
    const service = new StorefrontSecurityMaintenanceService(
      app.database as never,
      maintenance.database as never,
    );
    await expect(service.runOnce()).resolves.toBeUndefined();
    expect(app.queries.some((query) => query.includes("storefront_security_cleanup"))).toBe(true);
    expect(maintenance.queries).toContain("maintenance:SET LOCAL ROLE bomi_media_maintenance");
    expect(maintenance.queries.some((query) => query.includes("bomi.media_cleanup"))).toBe(false);
    expect(app.releases).toEqual([false]);
    expect(maintenance.releases).toEqual([true]);
    const errorLines = errorSpy.mock.calls.map((call) => String(call[0]));
    expect(
      errorLines.some((line) => {
        try {
          return JSON.parse(line).event === "storefront.media_quarantine_cleanup_error";
        } catch {
          return false;
        }
      }),
    ).toBe(true);
    expect(errorLines.join("\n")).not.toContain("secret");
  });

  it("skips scheduled media cleanup when DATABASE_URL_MAINTENANCE is not configured", async () => {
    const app = fakeAppDatabase();
    const maintenance = fakeMaintenanceDatabase({ configured: false });
    const service = new StorefrontSecurityMaintenanceService(
      app.database as never,
      maintenance.database as never,
    );
    await service.runOnce();
    expect(maintenance.queries).toEqual([]);
    expect(maintenance.releases).toEqual([]);
    const logLines = logSpy.mock.calls.map((call) => String(call[0]));
    expect(
      logLines.some((line) => {
        try {
          const entry = JSON.parse(line);
          return (
            entry.event === "storefront.media_quarantine_cleanup_skipped" &&
            entry.reason === "maintenance_database_not_configured"
          );
        } catch {
          return false;
        }
      }),
    ).toBe(true);
  });
});
