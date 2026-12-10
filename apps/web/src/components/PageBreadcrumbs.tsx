import Link from "next/link";

export type BreadcrumbItem = { href: string; label: string };

export function PageBreadcrumbs({ items }: { items: readonly BreadcrumbItem[] }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-sm">
      <ol className="flex flex-wrap items-center gap-2 text-[var(--bomi-text-muted)]">
        {items.map((item, index) => (
          <li key={item.href} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden className="text-[var(--bomi-line)]">/</span> : null}
            <Link
              href={item.href}
              className="bomi-focus-ring rounded-sm font-medium text-[var(--bomi-copper)] no-underline hover:text-[var(--bomi-ink)]"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}