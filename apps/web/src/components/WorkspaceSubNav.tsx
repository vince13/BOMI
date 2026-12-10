"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type WorkspaceNavLink = {
  href: string;
  label: string;
  exact?: boolean;
};

export function WorkspaceSubNav({
  links,
  ariaLabel,
  testId,
}: {
  links: readonly WorkspaceNavLink[];
  ariaLabel: string;
  testId?: string;
}) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={ariaLabel}
      className="-mx-1 mb-8 flex flex-wrap gap-x-1 gap-y-2 border-b border-[var(--bomi-border)]"
      data-testid={testId}
    >
      {links.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`bomi-focus-ring -mb-px min-h-11 border-b-[3px] px-3 py-2.5 text-sm font-medium no-underline transition-colors sm:min-h-0 sm:px-4 ${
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