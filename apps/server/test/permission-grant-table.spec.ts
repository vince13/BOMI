import {
  grantTableForPermissionCode,
  resolveGrantScopeForCode,
} from "../src/modules/organisation/application/permission-grant-table";

describe("permission-grant-table (IMPL-018)", () => {
  it("routes catalogue codes to the correct grant tables", () => {
    expect(grantTableForPermissionCode("access.manage_grants")).toBe("access_permission_grants");
    expect(grantTableForPermissionCode("workflow.approve")).toBe("workflow_permission_grants");
    expect(grantTableForPermissionCode("workforce.manage_employment")).toBe(
      "workforce_permission_grants",
    );
    expect(grantTableForPermissionCode("audit.read")).toBe("evidence_permission_grants");
    expect(grantTableForPermissionCode("food_and_beverage.read")).toBe("fb_permission_grants");
    expect(grantTableForPermissionCode("finance.post")).toBe("finance_permission_grants");
    expect(grantTableForPermissionCode("commerce.storefront.write")).toBe(
      "commerce_permission_grants",
    );
    expect(grantTableForPermissionCode("recruitment.read")).toBe("recruitment_permission_grants");
    expect(grantTableForPermissionCode("apps.install")).toBe("apps_permission_grants");
  });

  it("keeps audit.read at tenant scope inside business templates", () => {
    expect(
      resolveGrantScopeForCode("audit.read", "business", "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"),
    ).toEqual({ scopeType: "tenant", scopeId: null });
  });

  it("anchors workforce codes on business when tenant template and anchor provided", () => {
    const businessId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    expect(
      resolveGrantScopeForCode(
        "workforce.manage_employment",
        "tenant",
        null,
        businessId,
      ),
    ).toEqual({ scopeType: "business", scopeId: businessId });
    expect(
      resolveGrantScopeForCode("workflow.submit", "tenant", null, businessId),
    ).toEqual({ scopeType: "tenant", scopeId: null });
  });
});