import { activeModules, crossModuleAllowed, type ModuleActivation } from "./module-access";

const actor = "11111111-1111-4111-8111-111111111111";
const business = "c2222222-2222-4222-8222-222222222222";
const scope = { scopeType: "business" as const, scopeId: business };

function activation(module: ModuleActivation["module"], status: ModuleActivation["status"] = "active"): ModuleActivation {
  return { module, scopeType: "business", scopeId: business, status };
}

describe("module access", () => {
  it("treats a node with no activation as every module off", () => {
    expect(activeModules([], scope)).toEqual([]);
  });

  it("reports one, two, and all three modules on the same business", () => {
    expect(activeModules([activation("food_and_beverage")], scope)).toEqual(["food_and_beverage"]);
    expect(activeModules([activation("food_and_beverage"), activation("hospitality")], scope)).toEqual([
      "food_and_beverage",
      "hospitality",
    ]);
    expect(
      activeModules(
        [activation("food_and_beverage"), activation("hospitality"), activation("construction")],
        scope,
      ),
    ).toEqual(["food_and_beverage", "hospitality", "construction"]);
  });

  it("ignores a withdrawn activation", () => {
    expect(activeModules([activation("hospitality", "withdrawn")], scope)).toEqual([]);
  });

  it("refuses a cross-module read when both modules are active and no grant exists", () => {
    expect(
      crossModuleAllowed([], {
        actorUserAccountId: actor,
        sourceModule: "hospitality",
        targetModule: "food_and_beverage",
        action: "read",
        ...scope,
      }),
    ).toBe(false);
  });

  it("allows only the granted action for the named actor", () => {
    const grants = [
      {
        actorUserAccountId: actor,
        sourceModule: "hospitality" as const,
        targetModule: "food_and_beverage" as const,
        action: "read" as const,
        ...scope,
        status: "active" as const,
      },
    ];
    expect(
      crossModuleAllowed(grants, {
        actorUserAccountId: actor,
        sourceModule: "hospitality",
        targetModule: "food_and_beverage",
        action: "read",
        ...scope,
      }),
    ).toBe(true);
    expect(
      crossModuleAllowed(grants, {
        actorUserAccountId: actor,
        sourceModule: "hospitality",
        targetModule: "food_and_beverage",
        action: "write",
        ...scope,
      }),
    ).toBe(false);
    expect(
      crossModuleAllowed(grants, {
        actorUserAccountId: "33333333-3333-4333-8333-333333333333",
        sourceModule: "hospitality",
        targetModule: "food_and_beverage",
        action: "read",
        ...scope,
      }),
    ).toBe(false);
  });
});
