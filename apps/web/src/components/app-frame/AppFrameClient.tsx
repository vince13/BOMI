"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { NavGroup } from "./nav-config";
import type { AppFrameSession } from "./AppFrame";

export function AppFrameClient({
  children,
  navGroups,
  session,
  tenantLabel,
}: {
  children: React.ReactNode;
  navGroups: NavGroup[];
  session: AppFrameSession | null;
  tenantLabel: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="border-b border-[var(--bomi-border)] px-4 py-4">
        <Link href="/" className="bomi-display text-lg font-semibold no-underline">
          BOMI
        </Link>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">Business operations</p>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {navGroups.map((group) => (
          <div key={group.id} className="mb-4">
            <p className="px-2 text-[0.65rem] font-semibold uppercase tracking-wider text-[var(--bomi-text-muted)]">
              {group.label}
            </p>
            <ul className="mt-1 space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className={`block rounded-md px-3 py-2 text-sm no-underline ${
                      isActive(item.href)
                        ? "bg-[var(--bomi-ink)] font-medium text-[#f4f1ea] shadow-sm"
                        : "text-[var(--bomi-text)] hover:bg-[var(--bomi-surface)]"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--bomi-surface)]">
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 border-r border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] lg:block">
          {sidebar}
        </aside>
        {open ? (
          <div className="fixed inset-0 z-40 lg:hidden" role="presentation">
            <button
              type="button"
              aria-label="Close menu"
              className="absolute inset-0 bg-black/40"
              onClick={() => setOpen(false)}
            />
            <aside className="relative z-50 h-full w-64 bg-[var(--bomi-surface-raised)] shadow-lg">
              {sidebar}
            </aside>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="rounded border border-[var(--bomi-border)] px-2 py-1 text-sm lg:hidden"
                  aria-expanded={open}
                  aria-controls="mobile-nav"
                  onClick={() => setOpen(true)}
                >
                  Menu
                </button>
                <div className="text-sm">
                  <span className="text-[var(--bomi-text-muted)]">Organisation</span>
                  <p className="font-medium" title={session?.tenantId}>
                    {tenantLabel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm">
                {session ? (
                  <span className="hidden text-[var(--bomi-text-muted)] sm:inline">
                    Signed in
                  </span>
                ) : null}
                <form action="/api/session/sign-out" method="post">
                  <button
                    type="submit"
                    className="rounded-md border border-[var(--bomi-border)] px-3 py-1.5 text-sm font-medium"
                    data-logout
                  >
                    Sign out
                  </button>
                </form>
              </div>
            </div>
          </header>
          <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}