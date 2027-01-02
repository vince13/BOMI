"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { pickActiveNavHref } from "../../lib/nav-active";
import { canAccessPath, filterNavGroups } from "../../lib/nav-access";
import type { NavGroup } from "./nav-config";
import type { AppFrameSession } from "./AppFrame";
import { BomiBrand } from "../brand/BomiBrand";
import {
  BusinessContextSwitcher,
  type OperatingContextOption,
} from "./BusinessContextSwitcher";

export interface FramePermission {
  code: string;
  scope_type: string;
  scope_id: string | null;
  source: string;
}

export function AppFrameClient({
  children,
  navGroups,
  session,
  tenantLabel,
  operatingContexts = [],
  operatingBusinessId = null,
  selectedBusinessUnavailable = false,
  permissions = [],
  permissionsAvailable = false,
}: {
  children: React.ReactNode;
  navGroups: NavGroup[];
  session: AppFrameSession | null;
  tenantLabel: string;
  operatingContexts?: readonly OperatingContextOption[];
  operatingBusinessId?: string | null;
  selectedBusinessUnavailable?: boolean;
  permissions?: readonly FramePermission[];
  permissionsAvailable?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);
  const visibleGroups = filterNavGroups(navGroups, permissions, permissionsAvailable);
  const allowed = canAccessPath(pathname, permissions, permissionsAvailable);
  const activeHref = pickActiveNavHref(
    pathname,
    visibleGroups.flatMap((group) => group.items.map((item) => item.href)),
  );
  const isActive = (href: string) => href === activeHref;
  const profileName =
    session?.displayName || session?.email?.split("@")[0] || (session ? "Account" : "Signed out");
  const initials =
    profileName
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 2) || "B";

  useEffect(() => {
    if (!profileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setProfileOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [profileOpen]);

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="border-b border-[var(--bomi-border)] px-4 py-4">
        <BomiBrand showTagline variant="sidebar" />
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-4">
        {visibleGroups.map((group, index) => (
          <section
            key={group.id}
            aria-labelledby={`nav-group-${group.id}`}
            className={index > 0 ? "mt-4 border-t border-[var(--bomi-border)]/80 pt-4" : ""}
          >
            <div className="relative mx-0.5 overflow-hidden rounded-t-[var(--bomi-radius-md)] border border-[var(--bomi-border)] border-b-0 bg-[color-mix(in_srgb,var(--bomi-ink)_5%,var(--bomi-surface))]">
              <span
                className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[var(--bomi-copper)]"
                aria-hidden
              />
              <h2
                id={`nav-group-${group.id}`}
                className="bomi-display py-2 pl-3.5 pr-2.5 text-[0.7rem] font-semibold leading-snug tracking-[0.03em] text-[var(--bomi-ink)]"
              >
                {group.label}
              </h2>
            </div>
            <ul className="mx-0.5 space-y-0.5 rounded-b-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-1 shadow-[var(--bomi-shadow-sm)]">
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className={`bomi-focus-ring block rounded-[var(--bomi-radius-md)] border-l-[3px] px-3 py-2.5 text-sm no-underline transition-colors duration-150 ${
                      isActive(item.href)
                        ? "border-[var(--bomi-copper)] bg-[var(--bomi-accent-soft)] font-semibold text-[var(--bomi-ink)]"
                        : "border-transparent text-[var(--bomi-text)] hover:border-[var(--bomi-line)] hover:bg-[var(--bomi-surface)]"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--bomi-surface)]">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] lg:sticky lg:top-0 lg:block lg:h-screen lg:self-start">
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
            <aside className="relative z-50 h-full w-72 bg-[var(--bomi-surface-raised)] shadow-[var(--bomi-shadow-nav)]">
              {sidebar}
            </aside>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            data-app-header
            className="sticky top-0 z-30 border-b border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]/95 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="bomi-focus-ring inline-flex items-center gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-3 py-2 text-sm font-medium lg:hidden"
                  aria-expanded={open}
                  aria-controls="mobile-nav"
                  onClick={() => setOpen(true)}
                >
                  <span className="sr-only">Open navigation</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor">
                    <path d="M4 7h16v2H4V7zm0 5h16v2H4v-2zm0 5h16v2H4v-2z" />
                  </svg>
                  Menu
                </button>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
                  <BusinessContextSwitcher
                    contexts={operatingContexts}
                    activeTenantId={session?.tenantId ?? null}
                    activeBusinessId={operatingBusinessId}
                    selectedBusinessUnavailable={selectedBusinessUnavailable}
                  />
                  <div className="hidden text-sm md:block">
                    <span className="text-[var(--bomi-text-muted)]">Organisation (Tenant)</span>
                    <p
                      className="font-medium"
                      title={session?.tenantId}
                      data-testid="session-tenant-label"
                    >
                      {tenantLabel}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm">
                {session ? (
                  <div className="relative" ref={profileRef}>
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={profileOpen}
                      aria-controls="profile-menu"
                      onClick={() => setProfileOpen((current) => !current)}
                      className="bomi-focus-ring flex items-center gap-2 rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] py-1 pl-1 pr-2 transition-colors hover:bg-[var(--bomi-surface)]"
                      data-testid="profile-menu-button"
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--bomi-ink)] text-xs font-semibold text-[var(--bomi-paper)]"
                      >
                        {initials}
                      </span>
                      <span className="hidden max-w-40 truncate font-medium sm:block">
                        {profileName}
                      </span>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        fill="currentColor"
                        className={`shrink-0 transition-transform ${profileOpen ? "rotate-180" : ""}`}
                      >
                        <path d="M7 10l5 5 5-5H7z" />
                      </svg>
                    </button>
                    {profileOpen ? (
                      <div
                        id="profile-menu"
                        role="menu"
                        aria-label="Account menu"
                        className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] text-left shadow-[var(--bomi-shadow-nav)]"
                      >
                        <div className="border-b border-[var(--bomi-border)] px-4 py-3">
                          <p className="truncate text-sm font-semibold text-[var(--bomi-ink)]">
                            {profileName}
                          </p>
                          {session.email ? (
                            <p className="mt-0.5 truncate text-xs text-[var(--bomi-text-muted)]">
                              {session.email}
                            </p>
                          ) : null}
                          <p className="mt-1 truncate text-xs text-[var(--bomi-text-muted)]">
                            {tenantLabel}
                          </p>
                        </div>
                        <div className="py-1">
                          {canAccessPath("/businesses/add", permissions, permissionsAvailable) ? (
                            <Link
                              href="/businesses/add"
                              role="menuitem"
                              onClick={() => setProfileOpen(false)}
                              className="block px-4 py-2 text-sm no-underline hover:bg-[var(--bomi-surface)]"
                              data-testid="profile-add-business"
                            >
                              Add a business
                            </Link>
                          ) : null}
                          <Link
                            href="/account"
                            role="menuitem"
                            onClick={() => setProfileOpen(false)}
                            className="block px-4 py-2 text-sm no-underline hover:bg-[var(--bomi-surface)]"
                          >
                            Account and access
                          </Link>
                          <Link
                            href="/forms"
                            role="menuitem"
                            onClick={() => setProfileOpen(false)}
                            className="block px-4 py-2 text-sm no-underline hover:bg-[var(--bomi-surface)]"
                          >
                            Forms and documents
                          </Link>
                        </div>
                        <form
                          action="/api/session/sign-out"
                          method="post"
                          className="border-t border-[var(--bomi-border)]"
                        >
                          <button
                            type="submit"
                            role="menuitem"
                            className="w-full px-4 py-2.5 text-left text-sm font-medium text-[var(--bomi-warn)] hover:bg-[var(--bomi-surface)]"
                            data-logout
                          >
                            Sign out
                          </button>
                        </form>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <a
                    href="/login"
                    className="bomi-focus-ring rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-3 py-1.5 text-sm font-medium"
                  >
                    Sign in
                  </a>
                )}
              </div>
            </div>
          </header>
          <main className="mx-auto min-w-0 w-full max-w-6xl flex-1 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8 lg:px-8">
            {allowed ? (
              children
            ) : (
              <section
                role="alert"
                className="mx-auto mt-10 max-w-xl rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-6 text-center"
                data-testid="access-restricted"
              >
                <h1 className="text-xl font-semibold text-[var(--bomi-ink)]">Access restricted</h1>
                <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
                  Your current permissions do not include this module. Ask an administrator to add
                  the module at your business or team scope.
                </p>
                <Link href="/" className="mt-4 inline-block font-medium underline">
                  Return to dashboard
                </Link>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
