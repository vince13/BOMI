import Link from "next/link";
import { listPermissions } from "../../../../lib/organisation.server";
import { getAppInstallation } from "../../../../lib/app-hub.server";
import { AppConfigForm } from "../../../../components/app-hub/AppConfigForm";
import { InstallationActions } from "../../../../components/app-hub/InstallationActions";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

function statusTone(status: string): "neutral" | "good" | "warn" | "accent" {
  if (status === "active") return "good";
  if (status === "configured") return "accent";
  if (status === "suspended") return "warn";
  return "neutral";
}

function formatDateTime(value: string): string {
  try {
    return new Date(value).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  } catch {
    return value;
  }
}

export default async function AppInstallationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [installation, permissions] = await Promise.all([
    getAppInstallation(id),
    listPermissions(),
  ]);

  if (!installation.ok) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <Link href="/apps" className="bs-btn bs-btn-light">
            ← Back to App Hub
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Installation unavailable</StatusPill>
            <h1 className="bs-display mt-4 text-3xl">This installation is not available.</h1>
            <p className="mt-3 text-sm text-[var(--bs-muted)]">{installation.message}</p>
          </section>
        </div>
      </main>
    );
  }

  const detail = installation.data;
  const permissionList = permissions.ok ? permissions.data : [];
  const canAtBusiness = (code: string) =>
    permissionList.some(
      (permission) =>
        permission.code === code &&
        permission.scope_type === "business" &&
        permission.scope_id === detail.businessId,
    );
  const canManage = canAtBusiness("apps.manage");
  const canConfigure = canAtBusiness("apps.configure");
  const canUninstall = canAtBusiness("apps.uninstall");
  const configurable =
    canConfigure && detail.status !== "uninstalled" && detail.status !== "suspended";

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/apps" className="bs-btn bs-btn-light">
          ← Back to App Hub
        </Link>

        <section className="mt-5 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="bs-kicker">
                {detail.appCategory} · {detail.businessName}
              </p>
              <h1 className="bs-display mt-1 break-words text-4xl">{detail.appName}</h1>
              <p className="mt-1 font-mono text-xs text-[var(--bs-muted)]">{detail.appKey}</p>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
                {detail.appDescription}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={statusTone(detail.status)}>{detail.status}</StatusPill>
              <StatusPill tone="neutral">Installed v{detail.installedVersion}</StatusPill>
              {detail.updateAvailable && detail.latestVersion ? (
                <StatusPill tone="warn">Update v{detail.latestVersion}</StatusPill>
              ) : null}
            </div>
          </div>
          <div className="mt-6 border-t border-[var(--bs-line)] pt-5">
            <InstallationActions
              installationId={detail.id}
              status={detail.status}
              canManage={canManage}
              canConfigure={canConfigure}
              canUninstall={canUninstall}
              updateAvailable={detail.updateAvailable}
              latestVersion={detail.latestVersion}
            />
            {detail.status === "uninstalled" ? (
              <p className="mt-3 text-xs text-[var(--bs-muted)]">
                Uninstalled {detail.uninstalledAt ? formatDateTime(detail.uninstalledAt) : ""}.
                Configuration history and business data were retained. This installation can no
                longer be configured or activated; a new installation can be created from the
                catalogue.
              </p>
            ) : null}
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
          <section className="bs-card p-6">
            <p className="bs-kicker">Configuration</p>
            <h2 className="bs-display mt-1 text-3xl">Versioned application settings</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
              Every save creates an immutable configuration version validated against the
              installed application version schema (
              {detail.installedConfigSchemaRef} v{detail.installedConfigSchemaVersion}). Secrets belong
              in platform secret storage, not application configuration.
            </p>
            <div className="mt-6">
              {configurable ? (
                <AppConfigForm
                  key={`${detail.id}:${detail.currentConfigVersion ?? "none"}`}
                  installationId={detail.id}
                  schemaRef={detail.installedConfigSchemaRef}
                  initialConfig={detail.currentConfig}
                />
              ) : (
                <p className="rounded-xl border border-[var(--bs-line)] bg-white/70 p-4 text-sm text-[var(--bs-muted)]">
                  {detail.status === "uninstalled"
                    ? "This installation is uninstalled and cannot be reconfigured."
                    : detail.status === "suspended"
                      ? "Reactivate the application before changing its configuration."
                      : "You need apps.configure at this business to change application settings."}
                </p>
              )}
            </div>
            {detail.currentConfig ? (
              <div className="mt-8 border-t border-[var(--bs-line)] pt-5">
                <p className="bs-kicker">Current configuration</p>
                <pre className="mt-2 overflow-x-auto rounded-xl border border-[var(--bs-line)] bg-white/80 p-4 text-xs">
                  {JSON.stringify(detail.currentConfig, null, 2)}
                </pre>
              </div>
            ) : null}
          </section>

          <aside className="grid h-fit gap-4">
            <section className="bs-card p-5">
              <p className="bs-kicker">Installation record</p>
              <dl className="mt-3 grid gap-3 text-xs">
                <div>
                  <dt className="text-[var(--bs-muted)]">Business</dt>
                  <dd className="mt-0.5 font-semibold">{detail.businessName}</dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Installed</dt>
                  <dd className="mt-0.5 font-semibold">
                    {formatDateTime(detail.installedAt)} · v{detail.installedVersion}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Configuration version</dt>
                  <dd className="mt-0.5 font-semibold">
                    {detail.currentConfigVersion ? `v${detail.currentConfigVersion}` : "Not configured"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Latest published version</dt>
                  <dd className="mt-0.5 font-semibold">
                    {detail.latestVersion ? `v${detail.latestVersion}` : "Unavailable"}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Lifecycle history</p>
              <ol className="mt-3 grid gap-3">
                {detail.events.map((event) => (
                  <li
                    key={event.id}
                    className="border-l-2 border-[var(--bs-line)] pl-3 text-xs"
                  >
                    <p className="font-semibold">{event.eventType}</p>
                    <p className="text-[var(--bs-muted)]">{formatDateTime(event.occurredAt)}</p>
                    {Object.keys(event.detail).length > 0 ? (
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap text-[0.65rem] text-[var(--bs-muted)]">
                        {JSON.stringify(event.detail)}
                      </pre>
                    ) : null}
                  </li>
                ))}
              </ol>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Configuration versions</p>
              <ol className="mt-3 grid gap-2">
                {detail.configVersions.length === 0 ? (
                  <li className="text-xs text-[var(--bs-muted)]">No configuration saved yet.</li>
                ) : (
                  detail.configVersions.map((config) => (
                    <li key={config.id} className="text-xs">
                      <span className="font-semibold">v{config.version}</span>{" "}
                      <span className="text-[var(--bs-muted)]">
                        {formatDateTime(config.createdAt)}
                        {config.changeReason ? ` · ${config.changeReason}` : ""}
                      </span>
                    </li>
                  ))
                )}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
