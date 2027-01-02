export interface NavItem {
  href: string;
  label: string;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [{ href: "/", label: "Dashboard" }],
  },
  {
    id: "applications",
    label: "Applications",
    items: [
      { href: "/apps", label: "App Hub" },
      { href: "/apps/channels", label: "App channels" },
      { href: "/moments", label: "Moments" },
    ],
  },
  {
    id: "management",
    label: "People & admin",
    items: [
      { href: "/management", label: "Management hub" },
      { href: "/management/people", label: "People & team" },
      { href: "/management/recruitment", label: "Recruitment" },
      { href: "/management/access", label: "Access & permissions" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { href: "/workflow", label: "Workflow" },
      { href: "/forms", label: "Forms & documents" },
      { href: "/evidence", label: "Evidence & audit" },
      { href: "/reporting", label: "Reporting" },
      { href: "/intelligence", label: "Intelligence" },
    ],
  },
  {
    id: "finance",
    label: "Finance & supply",
    items: [
      { href: "/finance", label: "Finance" },
      { href: "/finance/reconciliation", label: "Reconciliation" },
      { href: "/procurement", label: "Procurement" },
      { href: "/inventory", label: "Inventory" },
      { href: "/assets", label: "Assets" },
    ],
  },
  {
    id: "industry",
    label: "Industries",
    items: [
      { href: "/food-and-beverage", label: "Food & beverage" },
      { href: "/hospitality", label: "Hospitality" },
      { href: "/construction", label: "Construction" },
    ],
  },
  {
    id: "commerce",
    label: "Commerce",
    items: [
      { href: "/storefront", label: "Storefront" },
      { href: "/orders", label: "Orders" },
    ],
  },
  {
    id: "setup",
    label: "Setup",
    items: [{ href: "/onboarding", label: "Business onboarding" }],
  },
];

export function flattenNav(): NavItem[] {
  return NAV_GROUPS.flatMap((g) => g.items);
}
