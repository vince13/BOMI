import { pickActiveNavHref } from "../apps/web/src/lib/nav-active";

const NAV = [
  "/",
  "/management",
  "/management/people",
  "/management/access",
  "/workflow",
  "/forms",
  "/finance",
  "/finance/reconciliation",
  "/procurement",
  "/onboarding",
];

describe("sidebar active link", () => {
  it("marks only the management hub on /management", () => {
    expect(pickActiveNavHref("/management", NAV)).toBe("/management");
  });

  it("does not keep the hub active on a child page", () => {
    expect(pickActiveNavHref("/management/people", NAV)).toBe("/management/people");
    expect(pickActiveNavHref("/management/access", NAV)).toBe("/management/access");
  });

  it("keeps the hub active for an unlisted child", () => {
    expect(pickActiveNavHref("/management/unknown", NAV)).toBe("/management");
  });

  it("prefers the reconciliation page over its parent", () => {
    expect(pickActiveNavHref("/finance/reconciliation", NAV)).toBe("/finance/reconciliation");
    expect(pickActiveNavHref("/finance", NAV)).toBe("/finance");
    expect(pickActiveNavHref("/finance/other", NAV)).toBe("/finance");
  });

  it("handles root and unrelated paths", () => {
    expect(pickActiveNavHref("/", NAV)).toBe("/");
    expect(pickActiveNavHref("/nothing-here", NAV)).toBeNull();
  });
});
