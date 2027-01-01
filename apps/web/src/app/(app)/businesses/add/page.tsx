import Link from "next/link";
import { PageHeader } from "../../../../components/PageHeader";
import { SurfaceCard } from "../../../../components/SurfaceCard";
import { canAccessPath } from "../../../../lib/nav-access";
import { listPermissions } from "../../../../lib/organisation.server";
import { Unavailable } from "../../../../components/DataPanel";

export const dynamic = "force-dynamic";

export default async function AddBusinessPage() {
  const permissions = await listPermissions();
  const allowed =
    permissions.ok &&
    canAccessPath("/businesses/add", permissions.data, true);
  if (!permissions.ok) {
    return <Unavailable result={permissions} />;
  }
  if (!allowed) {
    return (
      <>
        <PageHeader
          eyebrow="Businesses"
          title="Add a business"
          description="Only an authorised owner may initiate business activation."
        />
        <SurfaceCard>
          <p className="text-sm text-[var(--bomi-text-muted)]">
            You do not hold tenant-root <code>access.manage_grants</code> authority. Contact
            your organisation owner or tenant administrator.
          </p>
        </SurfaceCard>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Businesses"
        title="Add a business"
        description="Choose whether the business belongs to your existing group or operates as an independent company."
      />
      <div className="grid gap-4 md:grid-cols-2">
        <SurfaceCard>
          <h2 className="text-lg font-semibold text-[var(--bomi-ink)]">Existing group (Model A)</h2>
          <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
            Add another business under your current tenant. Each business keeps its own modules,
            permissions, and records while sharing the group tenant boundary.
          </p>
          <Link
            href="/onboarding/new?arrangement=group"
            className="bomi-focus-ring mt-4 inline-block rounded-[var(--bomi-radius-md)] bg-[var(--bomi-ink)] px-4 py-2 text-sm font-medium text-[var(--bomi-paper)] no-underline"
            data-testid="add-business-group"
          >
            Continue in group
          </Link>
        </SurfaceCard>
        <SurfaceCard>
          <h2 className="text-lg font-semibold text-[var(--bomi-ink)]">Independent business (Model B)</h2>
          <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
            Request a separate tenant with its own security boundary. You remain the initiating owner;
            platform verification may apply before activation completes.
          </p>
          <Link
            href="/onboarding/new?arrangement=independent"
            className="bomi-focus-ring mt-4 inline-block rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] px-4 py-2 text-sm font-medium no-underline"
            data-testid="add-business-independent"
          >
            Start independent activation
          </Link>
        </SurfaceCard>
      </div>
    </>
  );
}