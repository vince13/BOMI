import {
  getRoleTemplate,
  M6_PILOT_ADMIN_GRANT_DELTA_CODES,
} from "./role-templates";

describe("M6 role templates", () => {
  it("includes M6 write permissions on F&B operations administrator", () => {
    const template = getRoleTemplate("business_fb_operations_admin");
    expect(template).toBeDefined();
    for (const code of M6_PILOT_ADMIN_GRANT_DELTA_CODES) {
      expect(template?.permissionCodes).toContain(code);
    }
  });

  it("exposes segregated pilot templates", () => {
    expect(getRoleTemplate("business_pilot_finance_clerk")?.permissionCodes).toContain(
      "finance.record_payment",
    );
    expect(getRoleTemplate("business_pilot_inventory_counter")?.permissionCodes).toContain(
      "inventory.count",
    );
    expect(getRoleTemplate("business_pilot_exception_reviewer")?.permissionCodes).toContain(
      "reporting.review_exception",
    );
  });
});