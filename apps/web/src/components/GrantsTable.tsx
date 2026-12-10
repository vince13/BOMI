import type { ReactNode } from "react";

/** Shared table shell for grant admin tables. */
export function GrantsTableShell({
  children,
  empty,
}: {
  children?: ReactNode;
  empty?: ReactNode;
}) {
  if (empty) {
    return (
      <div className="mt-3 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-8 text-center text-sm text-[var(--bomi-text-muted)]">
        {empty}
      </div>
    );
  }
  return (
    <div className="mt-3 overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] shadow-[var(--bomi-shadow-sm)]">
      <table className="min-w-full text-left text-sm">{children}</table>
    </div>
  );
}

export function GrantsTableHead({ columns }: { columns: readonly string[] }) {
  return (
    <thead>
      <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
        {columns.map((col) => (
          <th
            key={col}
            scope="col"
            className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
          >
            {col}
          </th>
        ))}
      </tr>
    </thead>
  );
}