import {
  industryModuleForPermissionCode,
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