"use client";

import { WorkspaceSubNav } from "../WorkspaceSubNav";

const LINKS = [
  { href: "/food-and-beverage", label: "Overview", exact: true },
  { href: "/food-and-beverage/catalogue", label: "Catalogue" },
  { href: "/food-and-beverage/service", label: "Service & orders" },
  { href: "/food-and-beverage/kitchen", label: "Kitchen" },
] as const;

export function FbSubNav() {
  return (
    <WorkspaceSubNav links={LINKS} ariaLabel="Food and beverage sections" testId="fb-subnav" />
  );
}