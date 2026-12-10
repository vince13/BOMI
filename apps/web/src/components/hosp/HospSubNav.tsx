"use client";

import { WorkspaceSubNav } from "../WorkspaceSubNav";

const LINKS = [
  { href: "/hospitality", label: "Overview", exact: true },
  { href: "/hospitality/accommodation", label: "Rooms" },
  { href: "/hospitality/reservations", label: "Reservations" },
  { href: "/hospitality/front-desk", label: "Front desk" },
  { href: "/hospitality/housekeeping", label: "Housekeeping" },
] as const;

export function HospSubNav() {
  return (
    <WorkspaceSubNav links={LINKS} ariaLabel="Hospitality sections" testId="hosp-subnav" />
  );
}