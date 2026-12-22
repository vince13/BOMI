import Link from "next/link";

export function InventoryRegisterViewLinks({
  param,
  value,
  activeLabel = "Active",
  archiveLabel = "Archive",
}: {
  param: "items" | "locations";
  value: "active" | "archive";
  activeLabel?: string;
  archiveLabel?: string;
}) {
  const archiveHref =
    param === "items" ? "/inventory?items=archive" : "/inventory?locations=archive";
  const activeHref = "/inventory";
  const isArchive = value === "archive";
  return (
    <div className="mb-3 flex flex-wrap gap-2 text-sm">
      <Link
        href={activeHref}
        className={
          isArchive
            ? "font-semibold text-[var(--bomi-copper)] underline-offset-2 hover:underline"
            : "rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-1 font-semibold"
        }
      >
        {activeLabel}
      </Link>
      <Link
        href={archiveHref}
        className={
          isArchive
            ? "rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-1 font-semibold"
            : "font-semibold text-[var(--bomi-copper)] underline-offset-2 hover:underline"
        }
      >
        {archiveLabel}
      </Link>
    </div>
  );
}