import { canAccessPath, filterNavGroups, moduleAccessFor } from "../apps/web/src/lib/nav-access";
import type { NavGroup } from "../apps/web/src/components/app-frame/nav-config";

const fullGroups: NavGroup[] = [
  { id: "overview", label: "Overview", items: [{ href: "/", label: "Dashboard" }] },
  {
    id: "management",
    label: "People & admin",
    items: [
      { href: "/management", label: "Management hub" },
      { href: "/management/people", label: "People & team" },
      { href: "/management/access", label: "Access & permissions" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { href: "/workflow", label: "Workflow" },
      { href: "/forms", label: "Forms" },
      { href: "/reporting", label: "Reporting" },
    ],
  },
  {
    id: "finance",
    label: "Finance & supply",
    items: [
      { href: "/finance", label: "Finance" },
      { href: "/procurement", label: "Procurement" },
      { href: "/inventory", label: "Inventory" },
    ],
  },
];

const groups: NavGroup[] = [
  { id: "overview", label: "Overview", items: [{ href: "/", label: "Dashboard" }] },
  {
    id: "finance",
    label: "Finance & supply",
    items: [
      { href: "/finance", label: "Finance" },
      { href: "/finance/reconciliation", label: "Reconciliation" },
      { href: "/inventory", label: "Inventory" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { href: "/workflow", label: "Workflow" },
      { href: "/forms", label: "Forms" },
      { href: "/reporting", label: "Reporting" },
    ],
  },
];

const chair = [{ code: "finance.read" }, { code: "reporting.read" }, { code: "workflow.read" }];

describe("permission-aware navigation", () => {
  it("shows only modules the chair can read", () => {
    const filtered = filterNavGroups(groups, chair);
    expect(filtered.flatMap((group) => group.items.map((item) => item.href))).toEqual([
      "/",
      "/finance",
      "/finance/reconciliation",
      "/workflow",
      "/forms",
      "/reporting",
    ]);
  });

  it("hides finance, inventory and forms without their permissions", () => {
    const filtered = filterNavGroups(groups, [{ code: "reporting.read" }]);
    expect(filtered.flatMap((group) => group.items.map((item) => item.href))).toEqual([
      "/",
      "/reporting",
    ]);
  });

  it("uses the most specific path rule", () => {
    expect(moduleAccessFor("/finance/reconciliation")?.prefix).toBe("/finance");
    expect(canAccessPath("/finance/reconciliation", [{ code: "finance.read" }])).toBe(true);
    expect(canAccessPath("/forms/abc/print", [{ code: "workflow.submit" }])).toBe(true);
    expect(canAccessPath("/forms/abc/print", [{ code: "finance.read" }])).toBe(false);
  });

  it("allows unknown pages and fails open when the catalogue is unavailable", () => {
    expect(canAccessPath("/unknown", [])).toBe(true);
    expect(canAccessPath("/finance", [], false)).toBe(true);
    expect(filterNavGroups(groups, [], false)).toHaveLength(3);
  });

  it("keeps dashboard visible for every active member", () => {
    expect(canAccessPath("/", [])).toBe(true);
  });

  it("shows intelligence for any AI workspace permission, not just ai.read", () => {
    for (const code of [
      "ai.read",
      "ai.manage_providers",
      "ai.run_task",
      "ai.review_output",
      "ai.register_model",
      "ai.record_analysis",
    ]) {
      expect(
        canAccessPath("/intelligence", [{ code, scope_type: "business", scope_id: "b1" }]),
      ).toBe(true);
    }
    expect(canAccessPath("/intelligence", [{ code: "finance.read" }])).toBe(false);
  });

  it("requires tenant-scope access administration for the access page", () => {
    expect(
      canAccessPath("/management/access", [
        { code: "access.manage_grants", scope_type: "business", scope_id: "b1" },
      ]),
    ).toBe(false);
    expect(
      canAccessPath("/management/access", [
        { code: "access.manage_grants", scope_type: "tenant", scope_id: null },
      ]),
    ).toBe(true);
  });
});

describe("acceptance personas", () => {
  const visible = (
    permissions: Array<{ code: string; scope_type?: string; scope_id?: string | null }>,
  ) =>
    filterNavGroups(fullGroups, permissions)
      .flatMap((group) => group.items.map((item) => item.href))
      .filter((href) => href !== "/");
  const sorted = (
    permissions: Array<{ code: string; scope_type?: string; scope_id?: string | null }>,
  ) => visible(permissions).sort();

  it("chairman sees monitoring modules, not operations or settings", () => {
    expect(sorted([{ code: "finance.read" }, { code: "reporting.read" }])).toEqual(
      ["/finance", "/reporting"].sort(),
    );
  });

  it("operations manager sees operational modules without finance", () => {
    expect(
      sorted([
        { code: "workforce.read", scope_type: "business", scope_id: "b1" },
        { code: "inventory.read", scope_type: "business", scope_id: "b1" },
        { code: "procurement.read", scope_type: "business", scope_id: "b1" },
        { code: "workflow.read", scope_type: "business", scope_id: "b1" },
      ]),
    ).toEqual(
      [
        "/management",
        "/management/people",
        "/workflow",
        "/forms",
        "/procurement",
        "/inventory",
      ].sort(),
    );
  });

  it("accountant sees finance and reporting but not people administration", () => {
    expect(
      sorted([{ code: "finance.read" }, { code: "procurement.read" }, { code: "reporting.read" }]),
    ).toEqual(["/finance", "/procurement", "/reporting"].sort());
  });

  it("supervisor sees assigned operational modules only", () => {
    expect(
      sorted([
        { code: "workflow.submit", scope_type: "business", scope_id: "b1" },
        { code: "inventory.read", scope_type: "business", scope_id: "b1" },
        { code: "reporting.read", scope_type: "business", scope_id: "b1" },
      ]),
    ).toEqual(["/workflow", "/forms", "/reporting", "/inventory"].sort());
  });

  it("a user with no grants sees only the dashboard", () => {
    expect(visible([])).toEqual([]);
  });
});
