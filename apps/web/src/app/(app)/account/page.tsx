import { redirect } from "next/navigation";
import { loadAppFrameContext } from "../../../lib/app-session.server";
import { listNodes } from "../../../lib/organisation.server";
import { PageHeader } from "../../../components/PageHeader";
import { SurfaceCard } from "../../../components/SurfaceCard";
import { ContentSection } from "../../../components/ContentSection";

export const dynamic = "force-dynamic";

function initials(name: string): string {
  return (
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 2) || "B"
  );
}

export default async function AccountPage() {
  const { session, tenantLabel, permissions } = await loadAppFrameContext();
  if (!session) redirect("/login?reason=session");
  const nodes = await listNodes();
  const nodeLabels = new Map(nodes.map((node) => [`${node.scopeType}:${node.id}`, node.name]));
  const displayName = session.displayName || session.email?.split("@")[0] || "Account";
  const access = [...permissions].sort(
    (a, b) =>
      a.code.localeCompare(b.code) ||
      a.scope_type.localeCompare(b.scope_type) ||
      String(a.scope_id ?? "").localeCompare(String(b.scope_id ?? "")),
  );

  return (
    <main>
      <PageHeader
        title="Account and access"
        description="Your signed-in identity and the exact scopes where you hold a permission. BOMI does not widen a parent grant into a child node."
      />
      <SurfaceCard as="section" padding="lg">
        <div className="flex flex-wrap items-center gap-4">
          <span
            aria-hidden="true"
            className="grid h-16 w-16 place-items-center rounded-full bg-[var(--bomi-ink)] text-xl font-semibold text-[var(--bomi-paper)]"
          >
            {initials(displayName)}
          </span>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold text-[var(--bomi-ink)]">{displayName}</h2>
            {session.email ? (
              <p className="truncate text-sm text-[var(--bomi-text-muted)]">{session.email}</p>
            ) : null}
            <p className="text-sm text-[var(--bomi-text-muted)]">{tenantLabel}</p>
          </div>
        </div>
        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
              Account ID
            </dt>
            <dd className="mt-0.5 break-all font-mono text-xs">{session.userAccountId}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
              Organisation ID
            </dt>
            <dd className="mt-0.5 break-all font-mono text-xs">{session.tenantId}</dd>
          </div>
        </dl>
        <form action="/api/session/sign-out" method="post" className="mt-6">
          <button type="submit" className="bomi-btn-secondary bomi-focus-ring" data-logout>
            Sign out
          </button>
        </form>
      </SurfaceCard>

      <ContentSection
        title="Your effective permissions"
        description="A grant at one scope is shown for that scope only. Ask an administrator if a workspace is missing."
      >
        {access.length === 0 ? (
          <SurfaceCard as="section">
            <p className="text-sm text-[var(--bomi-text-muted)]">
              No permission is granted to this account yet. Ask an administrator to grant access at
              the correct business or team.
            </p>
          </SurfaceCard>
        ) : (
          <SurfaceCard as="section" padding="lg">
            <ul className="grid gap-2 sm:grid-cols-2">
              {access.map((permission) => {
                const scope =
                  permission.scope_type === "tenant"
                    ? "Tenant-wide"
                    : (nodeLabels.get(`${permission.scope_type}:${permission.scope_id}`) ??
                      permission.scope_type.replaceAll("_", " "));
                return (
                  <li
                    key={`${permission.code}:${permission.scope_type}:${permission.scope_id ?? ""}`}
                    className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-2"
                  >
                    <p className="font-mono text-xs text-[var(--bomi-text)]">{permission.code}</p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">{scope}</p>
                  </li>
                );
              })}
            </ul>
          </SurfaceCard>
        )}
      </ContentSection>
    </main>
  );
}
