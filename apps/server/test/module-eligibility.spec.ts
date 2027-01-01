import {
  industryModuleForPermissionCode,
  moduleEligibilityEnforced,
  permissionEligibleForActiveModules,
} from "../src/modules/organisation/application/module-eligibility";

describe("module eligibility", () => {
  it("maps industry permission prefixes", () => {
    expect(industryModuleForPermissionCode("hospitality.read")).toBe("hospitality");
    expect(industryModuleForPermissionCode("construction.project.read")).toBe("construction");
    expect(industryModuleForPermissionCode("food_and_beverage.batch.write")).toBe(
      "food_and_beverage",
    );
    expect(industryModuleForPermissionCode("commerce.order.read")).toBeNull();
  });

  it("allows core permissions regardless of active modules", () => {
    const active = new Set(["construction"]);
    expect(permissionEligibleForActiveModules("commerce.order.read", active)).toBe(true);
    expect(permissionEligibleForActiveModules("workforce.read", active)).toBe(true);
  });

  it("reads BOMI_ENFORCE_MODULE_ELIGIBILITY only in NODE_ENV=test and stays fail-closed in production", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousFlag = env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
    const previousEnv = env.NODE_ENV;
    try {
      env.NODE_ENV = "test";
      delete env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
      expect(moduleEligibilityEnforced()).toBe(true);
      env.BOMI_ENFORCE_MODULE_ELIGIBILITY = "0";
      expect(moduleEligibilityEnforced()).toBe(false);

      env.NODE_ENV = "production";
      expect(moduleEligibilityEnforced()).toBe(true);

      delete env.NODE_ENV;
      expect(moduleEligibilityEnforced()).toBe(true);
    } finally {
      if (previousFlag === undefined) delete env.BOMI_ENFORCE_MODULE_ELIGIBILITY;
      else env.BOMI_ENFORCE_MODULE_ELIGIBILITY = previousFlag;
      if (previousEnv === undefined) delete env.NODE_ENV;
      else env.NODE_ENV = previousEnv;
    }
  });

  it("requires hospitality module for hospitality permissions", () => {
    const constructionOnly = new Set(["construction"]);
    const withHospitality = new Set(["construction", "hospitality"]);
    expect(
      permissionEligibleForActiveModules("hospitality.read", constructionOnly, "hospitality"),
    ).toBe(false);
    expect(
      permissionEligibleForActiveModules("hospitality.read", withHospitality, "hospitality"),
    ).toBe(true);
  });
});