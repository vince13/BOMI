import { probeDatabaseConnection } from "./dependency-probe";

describe("probeDatabaseConnection", () => {
  it("stays off unless BOMI_DEPENDENCY_PROBE=1", async () => {
    const result = await probeDatabaseConnection({
      BOMI_DEPENDENCY_PROBE: undefined,
      DATABASE_URL: "postgres://example",
    });
    expect(result).toEqual({ ok: false, reason: "not_enabled" });
  });
});