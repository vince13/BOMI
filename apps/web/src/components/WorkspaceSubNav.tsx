"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type WorkspaceNavLink = {
  href: string;
  label: string;
  exact?: boolean;
};

export function WorkspaceSubNav({
  links,
  ariaLabel,
  testId,
  sticky = false,
}: {
  links: readonly WorkspaceNavLink[];
  ariaLabel: string;
  testId?: string;
  sticky?: boolean;
}) {
  const pathname = usePathname();
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    if (!sticky) return;
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    if (!header) return;
    const measure = () => setHeaderHeight(header.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [sticky]);

  return (
    <nav
      aria-label={ariaLabel}
      style={sticky && headerHeight > 0 ? { top: headerHeight } : undefined}
      className={`${
        sticky
          ? "sticky z-20 -mx-4 mb-8 border-b border-[var(--bomi-border)] bg-[var(--bomi-surface)]/95 px-4 backdrop-blur-sm lg:-mx-8 lg:px-8"
          : "-mx-1 mb-8 border-b border-[var(--bomi-border)]"
      } flex flex-wrap gap-x-1 gap-y-2`}
      data-testid={testId}
      data-sticky={sticky ? "true" : undefined}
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
