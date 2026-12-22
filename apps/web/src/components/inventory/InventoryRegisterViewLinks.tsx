import Link from "next/link";
import { inventoryRegisterHref } from "../../lib/inventory-register-url";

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
  const current = { itemsArchived, locationsArchived };
  const activeHref = inventoryRegisterHref(current, param, "active");
  const archiveHref = inventoryRegisterHref(current, param, "archive");
  const isArchive = value === "archive";

  const linkClass = (selected: boolean) =>
    selected
      ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
      : "text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]";

  return (
    <div
      className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-0.5 text-xs font-semibold sm:text-sm"
      role="tablist"
      aria-label={`${activeLabel} and ${archiveLabel}`}
    >
      <Link
        href={activeHref}
        role="tab"
        aria-selected={!isArchive}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(!isArchive)}`}
      >
        {activeLabel}
      </Link>
      <Link
        href={archiveHref}
        role="tab"
        aria-selected={isArchive}
        className={`rounded-full px-3 py-1 transition-colors ${linkClass(isArchive)}`}
      >
        {archiveLabel}
      </Link>
    </div>
  );
}

/** @deprecated Use InventoryRegisterViewToggle inside register tables. */
export const InventoryRegisterViewLinks = InventoryRegisterViewToggle;