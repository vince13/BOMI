import { directoryEffectivePermissionsQuerySchema } from "../packages/validation/src/core-api";

const user = "11111111-1111-4111-8111-111111111111";
const scope = "22222222-2222-4222-8222-222222222222";

describe("effective permission scope query", () => {
  it("accepts tenant scope without a scope id", () => {
    expect(
      directoryEffectivePermissionsQuerySchema.parse({
        actorUserAccountId: user,
        scopeType: "tenant",
      }).scopeType,
    ).toBe("tenant");
  });

  it("accepts a node scope with an id", () => {
    expect(
      directoryEffectivePermissionsQuerySchema.parse({
        actorUserAccountId: user,
        scopeType: "business",
        scopeId: scope,
      }).scopeId,
    ).toBe(scope);
  });

  it("rejects a node scope without an id and a tenant scope with an id", () => {
    expect(() =>
      directoryEffectivePermissionsQuerySchema.parse({
        actorUserAccountId: user,
        scopeType: "business",
      }),
    ).toThrow();
    expect(() =>
      directoryEffectivePermissionsQuerySchema.parse({
        actorUserAccountId: user,
        scopeType: "tenant",
        scopeId: scope,
      }),
    ).toThrow();
  });
});
