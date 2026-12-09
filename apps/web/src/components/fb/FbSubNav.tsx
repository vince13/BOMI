"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/food-and-beverage", label: "Overview", exact: true },
  { href: "/food-and-beverage/catalogue", label: "Catalogue" },
  { href: "/food-and-beverage/service", label: "Service & orders" },
  { href: "/food-and-beverage/kitchen", label: "Kitchen" },
] as const;

export function FbSubNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Food and beverage sections"
      className="mb-8 flex flex-wrap gap-2 border-b border-[var(--bomi-border)] pb-4"
      data-testid="fb-subnav"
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