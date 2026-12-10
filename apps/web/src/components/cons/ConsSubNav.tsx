"use client";

import { WorkspaceSubNav } from "../WorkspaceSubNav";

const LINKS = [
  { href: "/construction", label: "Overview", exact: true },
  { href: "/construction/projects", label: "Projects & sites" },
  { href: "/construction/field", label: "Field progress" },
  { href: "/construction/commercial", label: "Commercial" },
] as const;

export function ConsSubNav() {
  return (
    <WorkspaceSubNav links={LINKS} ariaLabel="Construction sections" testId="cons-subnav" />
  );
}