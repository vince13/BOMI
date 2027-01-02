import Link from "next/link";
import { listPermissions } from "../../../lib/organisation.server";
import {
  getAppCatalogue,
  getAppInstallations,
  loadAppHubBusinessContext,
  type AppCatalogueEntry,
  type AppInstallationSummary,
} from "../../../lib/app-hub.server";
import { InstallAppButton } from "../../../components/app-hub/InstallAppButton";
import { StatusPill } from "../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

function installationTone(status: string): "neutral" | "good" | "warn" | "accent" {
  if (status === "active") return "good";
  if (status === "configured") return "accent";
  if (status === "suspended") return "warn";
  return "neutral";
}

function catalogueCard(
  entry: AppCatalogueEntry,
  businessId: string,
  canInstall: boolean,
  key: string,
) {
  const current = entry.currentVersion;
  return (
    <article key={key} className="bs-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="bs-kicker">
            {entry.category} · {entry.publisher}
          </p>
          <h3 className="bs-display mt-1 text-2xl">{entry.name}</h3>
          <p className="mt-1 font-mono text-[0.7rem] text-[var(--bs-muted)]">{entry.appKey}</p>
        </div>
        <StatusPill tone="neutral">
          {current ? `v${current.version}` : "No published version"}
        </StatusPill>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--bs-muted)]">{entry.description}</p>
      <dl className="mt-4 grid gap-2 text-xs text-[var(--bs-muted)]">
        <div>
          <dt className="inline font-semibold text-[var(--bs-ink)]">Placements: </dt>
          <dd className="inline">
            {current?.supportedPlacementTypes.length
              ? current.supportedPlacementTypes.join(", ").replaceAll("_", " ")
              : "None declared"}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold text-[var(--bs-ink)]">Config schema: </dt>
          <dd className="inline">
            {current
              ? `${current.configSchemaRef} (v${current.configSchemaVersion})`
              : "Unavailable"}
          </dd>
        </div>
      </dl>
      <div className="mt-5">
        {canInstall && current ? (
          <InstallAppButton appKey={entry.appKey} businessId={businessId} />
        ) : (
          <p className="text-xs text-[var(--bs-muted)]">
            {canInstall
              ? "A published version is required before installation."
              : "You need apps.install at this business to install applications."}
          </p>
        )}
      </div>
    </article>
  );
}

function installationCard(installation: AppInstallationSummary) {
  return (
    <article key={installation.id} className="bs-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="bs-kicker">{installation.appCategory}</p>
          <h3 className="bs-display mt-1 text-2xl">{installation.appName}</h3>
          <p className="mt-1 font-mono text-[0.7rem] text-[var(--bs-muted)]">
            {installation.appKey}
          </p>
        </div>
        <StatusPill tone={installationTone(installation.status)}>{installation.status}</StatusPill>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--bs-muted)]">
        {installation.appDescription}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
        <div>
          <dt className="text-[var(--bs-muted)]">Installed version</dt>
          <dd className="mt-0.5 font-semibold">{installation.installedVersion}</dd>
        </div>
        <div>
          <dt className="text-[var(--bs-muted)]">Configuration</dt>
          <dd className="mt-0.5 font-semibold">
            {installation.currentConfigVersion
              ? `v${installation.currentConfigVersion}`
              : "Not configured"}
          </dd>
        </div>
      </dl>
      {installation.updateAvailable && installation.latestVersion ? (
        <p className="mt-3 text-xs font-semibold text-[var(--bs-accent)]">
          Update available: v{installation.latestVersion}
        </p>
      ) : null}
      <div className="mt-4">
        <Link href={`/apps/${installation.id}`} className="bs-btn bs-btn-light">
          Manage installation
        </Link>
      </div>
    </article>
  );
}

export default async function AppHubPage() {
  const [context, permissions] = await Promise.all([
    loadAppHubBusinessContext(),
    listPermissions(),
  ]);
  const permissionList = permissions.ok ? permissions.data : [];
  const canAtBusiness = (code: string) =>
    Boolean(
      context.businessId &&
        permissionList.some(
          (permission) =>
            permission.code === code &&
            permission.scope_type === "business" &&
            permission.scope_id === context.businessId,
        ),
    );
  const canCatalogueRead = canAtBusiness("apps.catalogue.read");
  const canInstall = canAtBusiness("apps.install");
  const canManage = canAtBusiness("apps.manage");

  const [catalogueResult, installationsResult] =
    context.ok && context.businessId
      ? await Promise.all([
          canCatalogueRead ? getAppCatalogue(context.businessId) : Promise.resolve(null),
          canManage ? getAppInstallations(context.businessId) : Promise.resolve(null),
        ])
      : [null, null];
  const catalogue = catalogueResult?.ok ? catalogueResult.data : [];
  const installations = installationsResult?.ok ? installationsResult.data : [];

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <section className="relative overflow-hidden rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-10">
          <p className="bs-kicker">BOMI App Hub</p>
          <h1 className="bs-display mt-3 max-w-2xl text-5xl sm:text-6xl">
            Applications for the business, on your terms.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--bs-muted)]">
            Install, configure and manage BOMI applications. Installation is independent from
            website publication; installing an application does not publish it or destroy business
            data on uninstall.
          </p>
          {context.ok ? (
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--bs-line)] bg-white/70 px-3 py-1.5 text-xs font-semibold">
              Business: {context.businessName}
            </p>
          ) : null}
        </section>

        {!context.ok ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
          >
            {context.message ?? "No business context is available."}
          </p>
        ) : null}

        {!permissions.ok ? (
          <p
            role="alert"
            className="mt-6 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
          >
            Permissions could not be verified: {permissions.message}
          </p>
        ) : null}

        {context.ok && context.businessId ? (
          <>
            <section className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="bs-kicker">Catalogue</p>
                  <h2 className="bs-display mt-1 text-3xl">Available applications</h2>
                </div>
                <Link href="/storefront" className="bs-btn bs-btn-light">
                  Website channels
                </Link>
              </div>
              {!canCatalogueRead ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  Your account needs apps.catalogue.read at this business to browse the application
                  catalogue.
                </p>
              ) : catalogueResult && !catalogueResult.ok ? (
                <p
                  role="alert"
                  className="mt-5 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                >
                  Catalogue could not be loaded: {catalogueResult.message}
                </p>
              ) : catalogue.length === 0 ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  No published applications are available to install.
                </p>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {catalogue.map((entry) =>
                    catalogueCard(entry, context.businessId as string, canInstall, entry.id),
                  )}
                </div>
              )}
            </section>

            <section className="mt-12">
              <div>
                <p className="bs-kicker">Installed</p>
                <h2 className="bs-display mt-1 text-3xl">Installed applications</h2>
              </div>
              {!canManage ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  Your account needs apps.manage at this business to view and manage installed
                  applications.
                </p>
              ) : installationsResult && !installationsResult.ok ? (
                <p
                  role="alert"
                  className="mt-5 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                >
                  Installations could not be loaded: {installationsResult.message}
                </p>
              ) : installations.length === 0 ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  No applications are installed for this business yet. Install one from the
                  catalogue above.
                </p>
              ) : (
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {installations.map((installation) => installationCard(installation))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
