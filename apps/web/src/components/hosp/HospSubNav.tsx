"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/hospitality", label: "Overview", exact: true },
  { href: "/hospitality/accommodation", label: "Rooms" },
  { href: "/hospitality/reservations", label: "Reservations" },
  { href: "/hospitality/front-desk", label: "Front desk" },
  { href: "/hospitality/housekeeping", label: "Housekeeping" },
] as const;

export function HospSubNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Hospitality sections"
      className="mb-8 flex flex-wrap gap-2 border-b border-[var(--bomi-border)] pb-4"
      data-testid="hosp-subnav"
    >
      {LINKS.map((link) => {
        const exact = "exact" in link && link.exact;
        const active = exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-4 py-2 text-sm font-medium no-underline transition-colors ${
              active
                ? "bomi-on-ink bg-[var(--bomi-ink)] shadow-sm"
                : "bg-[var(--bomi-surface)] text-[var(--bomi-text)] hover:bg-white"
            }`}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}