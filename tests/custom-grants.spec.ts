import { planCustomGrants } from "../apps/server/src/modules/organisation/application/custom-grants";
import { isGrantablePermissionCode } from "../apps/server/src/modules/organisation/application/permission-grant-table";

const business = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("custom grant planning", () => {
  it("routes each permission to its own table at a business", () => {
    const plans = planCustomGrants({
      actorUserAccountId: "user-1",
      permissionCodes: [
        "finance.read",
        "inventory.read",
        "workflow.submit",
        "access.manage_grants",
      ],
      scopeType: "business",
      scopeId: business,
    });
    expect(plans.map((plan) => plan.table)).toEqual([
      "finance_permission_grants",
      "inventory_permission_grants",
      "workflow_permission_grants",
      "access_permission_grants",
    ]);
    expect(plans.every((plan) => plan.scopeType === "business" && plan.scopeId === business)).toBe(
      true,
    );
  });

  it("allows tenant-capable families at tenant", () => {
    const plans = planCustomGrants({
      actorUserAccountId: "user-1",
      permissionCodes: ["access.manage_grants", "workflow.approve", "evidence.read", "audit.read"],
      scopeType: "tenant",
      scopeId: null,
    });
    expect(plans.every((plan) => plan.scopeType === "tenant" && plan.scopeId === null)).toBe(true);
    expect(plans).toHaveLength(4);
  });

  it("refuses operational permissions tenant-wide", () => {
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["finance.read"],
        scopeType: "tenant",
        scopeId: null,
      }),
    ).toThrow(/business or lower level/);
  });

  it("anchors workforce grants to the chosen business", () => {
    const plans = planCustomGrants({
      actorUserAccountId: "user-1",
      permissionCodes: ["workforce.read"],
      scopeType: "tenant",
      scopeId: null,
      anchorBusinessScopeId: business,
    });
    expect(plans[0]).toMatchObject({
      table: "workforce_permission_grants",
      scopeType: "business",
      scopeId: business,
    });
  });

  it("requires the anchor for tenant workforce grants", () => {
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["workforce.read"],
        scopeType: "tenant",
        scopeId: null,
      }),
    ).toThrow(/business to attach to/);
  });

  it("rejects unknown codes and duplicate selections", () => {
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["made.up"],
        scopeType: "business",
        scopeId: business,
      }),
    ).toThrow(/Unknown permission/);
    const plans = planCustomGrants({
      actorUserAccountId: "user-1",
      permissionCodes: ["finance.read", "finance.read"],
      scopeType: "business",
      scopeId: business,
    });
    expect(plans).toHaveLength(1);
  });

  it("requires a node when granting below tenant", () => {
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["finance.read"],
        scopeType: "business",
        scopeId: null,
      }),
    ).toThrow(/organisational scope/);
  });
});

describe("shared authority duties", () => {
  it("are not module-grantable", () => {
    expect(isGrantablePermissionCode("shared.approve_payment")).toBe(false);
    expect(isGrantablePermissionCode("shared.record_receipt")).toBe(false);
    expect(isGrantablePermissionCode("finance.read")).toBe(true);
    expect(isGrantablePermissionCode("access.manage_grants")).toBe(true);
    expect(isGrantablePermissionCode("audit.read")).toBe(true);
  });

  it("return a clear refusal instead of Unknown permission", () => {
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["shared.approve_payment"],
        scopeType: "business",
        scopeId: business,
      }),
    ).toThrow(/shared authority duty/);
  });
});
