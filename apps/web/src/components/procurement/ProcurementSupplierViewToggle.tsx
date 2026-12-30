"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { procurementSupplierRegisterHref } from "../../lib/procurement-supplier-register-url";

export function ProcurementSupplierViewToggle({
  archivedView,
}: {
  archivedView: boolean;
}) {
  const router = useRouter();
  const activeHref = procurementSupplierRegisterHref(false);
  const archiveHref = procurementSupplierRegisterHref(true);

  const linkClass = (selected: boolean) =>
    selected
      ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
      : "text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]";

  function navigate(href: string, event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    router.push(href, { scroll: false });
  }

  return (
    <div
      className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-0.5 text-xs font-semibold sm:text-sm"
      role="tablist"
      aria-label="Active and archived suppliers"
    >
      <Link
        href={activeHref}
        scroll={false}
        role="tab"
        aria-selected={!archivedView}
        onClick={(event) => navigate(activeHref, event)}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(!archivedView)}`}
      >
        Active
      </Link>
      <Link
        href={archiveHref}
        scroll={false}
        role="tab"
        aria-selected={archivedView}
        onClick={(event) => navigate(archiveHref, event)}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(archivedView)}`}
      >
        Archived
      </Link>
    </div>
  );
}