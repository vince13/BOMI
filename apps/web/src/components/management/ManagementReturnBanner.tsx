import Link from "next/link";

export function ManagementReturnBanner({ returnHref }: { returnHref: string }) {
  return (
    <p className="mb-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-3 text-sm text-[var(--bomi-text-muted)]">
      You came from another workspace page.{" "}
      <Link href={returnHref} className="font-medium text-[var(--bomi-copper)]">
        Return to where you were
      </Link>
      .
    </p>
  );
}