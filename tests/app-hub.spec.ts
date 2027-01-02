import { planCustomGrants } from "../apps/server/src/modules/organisation/application/custom-grants";
import {
  grantTableForPermissionCode,
  isGrantablePermissionCode,
} from "../apps/server/src/modules/organisation/application/permission-grant-table";
import {
  BUSINESS_APPS_ADMIN_CODES,
  BUSINESS_MOMENTS_ADMIN_CODES,
  getRoleTemplate,
} from "../apps/server/src/modules/organisation/application/role-templates";
import { canAccessPath, filterNavGroups } from "../apps/web/src/lib/nav-access";
import { NAV_GROUPS } from "../apps/web/src/components/app-frame/nav-config";

const business = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("BOMI App Hub permission and navigation wiring", () => {
  it("routes apps.* codes to apps_permission_grants and makes them grantable", () => {
    for (const code of [
      "apps.catalogue.read",
      "apps.install",
      "apps.manage",
      "apps.configure",
      "apps.placements.manage",
      "apps.publish",
      "apps.uninstall",
    ]) {
      expect(grantTableForPermissionCode(code)).toBe("apps_permission_grants");
      expect(isGrantablePermissionCode(code)).toBe(true);
    }
  });

  it("plans business-scoped app grants and refuses tenant-wide operational grants", () => {
    const plans = planCustomGrants({
      actorUserAccountId: "user-1",
      permissionCodes: ["apps.install", "apps.manage"],
      scopeType: "business",
      scopeId: business,
    });
    expect(plans).toEqual([
      {
        code: "apps.install",
        table: "apps_permission_grants",
        scopeType: "business",
        scopeId: business,
      },
      {
        code: "apps.manage",
        table: "apps_permission_grants",
        scopeType: "business",
        scopeId: business,
      },
    ]);
    expect(() =>
      planCustomGrants({
        actorUserAccountId: "user-1",
        permissionCodes: ["apps.install"],
        scopeType: "tenant",
        scopeId: null,
      }),
    ).toThrow(/business or lower level/);
  });

  it("exposes business App Hub and Moments administrator role templates", () => {
    const template = getRoleTemplate("business_apps_admin");
    expect(template).toBeDefined();
    expect(template?.scopeKind).toBe("business");
    expect([...(template?.permissionCodes ?? [])].sort()).toEqual(
      [...BUSINESS_APPS_ADMIN_CODES].sort(),
    );
    const momentsTemplate = getRoleTemplate("business_moments_admin");
    expect(momentsTemplate?.scopeKind).toBe("business");
    expect([...(momentsTemplate?.permissionCodes ?? [])].sort()).toEqual(
      [...BUSINESS_MOMENTS_ADMIN_CODES].sort(),
    );
  });

  it("shows the App Hub navigation item only when an app permission is held", () => {
    expect(NAV_GROUPS.some((group) => group.items.some((item) => item.href === "/apps"))).toBe(true);
    expect(
      NAV_GROUPS.some((group) => group.items.some((item) => item.href === "/apps/channels")),
    ).toBe(true);
    expect(canAccessPath("/apps", [{ code: "apps.catalogue.read" }])).toBe(true);
    expect(canAccessPath("/apps/installation-1", [{ code: "apps.manage" }])).toBe(true);
    expect(canAccessPath("/apps/placements/placement-1", [{ code: "apps.publish" }])).toBe(true);
    expect(canAccessPath("/moments", [{ code: "moments.events.manage" }])).toBe(true);
    expect(canAccessPath("/moments/event-1", [{ code: "moments.media.moderate" }])).toBe(true);
    expect(canAccessPath("/moments", [{ code: "apps.manage" }])).toBe(false);
    expect(
      NAV_GROUPS.some((group) => group.items.some((item) => item.href === "/moments")),
    ).toBe(true);
    expect(canAccessPath("/apps", [{ code: "finance.read" }])).toBe(false);
    const visible = filterNavGroups(NAV_GROUPS, [{ code: "apps.catalogue.read" }]);
    expect(visible.flatMap((group) => group.items.map((item) => item.href))).toContain("/apps");
    expect(visible.flatMap((group) => group.items.map((item) => item.href))).not.toContain(
      "/finance",
    );
  });
});
