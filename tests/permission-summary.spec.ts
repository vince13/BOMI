import {
  groupPermissionsByCategory,
  permissionCategory,
} from "../apps/web/src/lib/permission-summary";

describe("invitation permission summary", () => {
  it("classifies read, change, approval and administrative grants", () => {
    expect(permissionCategory("finance.read")).toBe("read");
    expect(permissionCategory("audit.read")).toBe("read");
    expect(permissionCategory("finance.record_payment")).toBe("change");
    expect(permissionCategory("workflow.approve")).toBe("approve");
    expect(permissionCategory("reporting.review_exception")).toBe("approve");
    expect(permissionCategory("procurement.match_invoice")).toBe("approve");
    expect(permissionCategory("access.manage_grants")).toBe("admin");
    expect(permissionCategory("shared.manage_organisation")).toBe("admin");
  });

  it("groups selected permissions for the review screen", () => {
    const grouped = groupPermissionsByCategory([
      { code: "finance.read", name: "Read finance" },
      { code: "finance.record_payment", name: "Record payment" },
      { code: "workflow.approve", name: "Approve workflow" },
      { code: "access.manage_grants", name: "Administer grants" },
    ]);
    expect(grouped.read.map((item) => item.name)).toEqual(["Read finance"]);
    expect(grouped.change.map((item) => item.name)).toEqual(["Record payment"]);
    expect(grouped.approve.map((item) => item.name)).toEqual(["Approve workflow"]);
    expect(grouped.admin.map((item) => item.name)).toEqual(["Administer grants"]);
  });
});
