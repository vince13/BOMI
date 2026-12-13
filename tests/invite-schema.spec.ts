import { staffOnboardingSchema } from "../packages/validation/src/core-api";

const base = {
  email: "chair@example.com",
  legalName: "Chair Person",
  scopeType: "business" as const,
  scopeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
};

describe("invitation payload", () => {
  it("accepts position, template and permissions", () => {
    const parsed = staffOnboardingSchema.parse({
      ...base,
      positionTitle: "Chairman",
      positionResponsibility: "Oversee the business.",
      permissionCodes: ["finance.read", "reporting.read"],
    });
    expect(parsed.positionTitle).toBe("Chairman");
    expect(parsed.permissionCodes).toEqual(["finance.read", "reporting.read"]);
  });

  it("accepts an existing position and team", () => {
    expect(() =>
      staffOnboardingSchema.parse({
        ...base,
        positionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        departmentId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        teamId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      }),
    ).not.toThrow();
  });

  it("rejects an invalid email or unknown fields", () => {
    expect(() => staffOnboardingSchema.parse({ ...base, email: "not-an-email" })).toThrow();
    expect(() => staffOnboardingSchema.parse({ ...base, role: "admin" })).toThrow();
  });
});
