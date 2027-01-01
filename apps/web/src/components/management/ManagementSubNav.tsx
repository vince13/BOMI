"use client";

import { WorkspaceSubNav } from "../WorkspaceSubNav";

const LINKS = [
  { href: "/management", label: "Hub", exact: true },
  { href: "/management/organisation", label: "Organisation" },
  { href: "/management/people", label: "People" },
  { href: "/management/recruitment", label: "Recruitment" },
  { href: "/management/access", label: "Access" },
] as const;

export function ManagementSubNav() {
  return (
    <WorkspaceSubNav
      links={LINKS}
      ariaLabel="Management sections"
      testId="management-subnav"
      sticky
    />
  );
}
