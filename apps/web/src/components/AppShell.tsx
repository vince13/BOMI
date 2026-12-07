import Link from "next/link";
const links = [
  ["/", "Owner"],
  ["/management", "Management"],
  ["/finance", "Finance"],
  ["/procurement", "Procurement"],
  ["/inventory", "Inventory"],
  ["/assets", "Assets"],
  ["/food-and-beverage", "Food & Beverage"],
  ["/workflow", "Workflow"],
  ["/evidence", "Evidence & audit"],
  ["/onboarding", "Onboarding"],
];
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--bomi-line)] bg-[var(--bomi-ink)] text-[var(--bomi-paper)]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Link href="/" className="text-xl no-underline">
            BOMI <span className="text-sm text-white/70">Operations</span>
          </Link>
          <form action="/api/session/sign-out" method="post">
            <button className="rounded border border-white/30 px-3 py-2" type="submit" data-logout>
              Sign out
            </button>
          </form>
        </div>
        <nav
          aria-label="Operational workspaces"
          className="mx-auto max-w-7xl overflow-x-auto px-4 pb-3 sm:px-6"
        >
          <ul className="flex min-w-max gap-2">
            {links.map(([href, label]) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-block rounded px-3 py-2 text-sm no-underline hover:bg-white/10"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</div>
    </div>
  );
}
