"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type MouseEvent } from "react";
import { inventoryRegisterHref } from "../../lib/inventory-register-url";

const SCROLL_STORAGE_KEY = "bomi.inventory.registerScrollY";

export function InventoryRegisterViewToggle({
  param,
  value,
  itemsArchived,
  locationsArchived,
  activeLabel = "Active",
  archiveLabel = "Archive",
}: {
  param: "items" | "locations";
  value: "active" | "archive";
  itemsArchived: boolean;
  locationsArchived: boolean;
  activeLabel?: string;
  archiveLabel?: string;
}) {
  const router = useRouter();
  const current = { itemsArchived, locationsArchived };
  const activeHref = inventoryRegisterHref(current, param, "active");
  const archiveHref = inventoryRegisterHref(current, param, "archive");
  const isArchive = value === "archive";

  useEffect(() => {
    const raw = sessionStorage.getItem(SCROLL_STORAGE_KEY);
    if (raw === null) return;
    sessionStorage.removeItem(SCROLL_STORAGE_KEY);
    const y = Number(raw);
    if (!Number.isFinite(y)) return;
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, left: 0, behavior: "instant" });
    });
  }, [itemsArchived, locationsArchived]);

  const linkClass = (selected: boolean) =>
    selected
      ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
      : "text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]";

  function navigate(href: string, event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    sessionStorage.setItem(SCROLL_STORAGE_KEY, String(window.scrollY));
    router.push(href, { scroll: false });
  }

  return (
    <div
      className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-0.5 text-xs font-semibold sm:text-sm"
      role="tablist"
      aria-label={`${activeLabel} and ${archiveLabel}`}
    >
      <Link
        href={activeHref}
        scroll={false}
        role="tab"
        aria-selected={!isArchive}
        onClick={(event) => navigate(activeHref, event)}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(!isArchive)}`}
      >
        {activeLabel}
      </Link>
      <Link
        href={archiveHref}
        scroll={false}
        role="tab"
        aria-selected={isArchive}
        onClick={(event) => navigate(archiveHref, event)}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(isArchive)}`}
      >
        {archiveLabel}
      </Link>
    </div>
  );
}

/** @deprecated Use InventoryRegisterViewToggle inside register tables. */
export const InventoryRegisterViewLinks = InventoryRegisterViewToggle;