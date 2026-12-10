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
      className="-mx-1 mb-8 flex flex-wrap gap-x-1 gap-y-2 border-b border-[var(--bomi-border)]"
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
            className={`bomi-focus-ring -mb-px border-b-[3px] px-3 py-2.5 text-sm font-medium no-underline transition-colors sm:px-4 ${
              active
                ? "border-[var(--bomi-copper)] text-[var(--bomi-ink)]"
                : "border-transparent text-[var(--bomi-text-muted)] hover:border-[var(--bomi-line)] hover:text-[var(--bomi-text)]"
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