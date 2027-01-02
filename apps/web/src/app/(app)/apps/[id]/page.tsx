import Link from "next/link";
import { listPermissions } from "../../../../lib/organisation.server";
import {
  getAppChannels,
  getAppInstallation,
  getAppPlacements,
} from "../../../../lib/app-hub.server";
import {
  configSummaryEntries,
  installationEventPresentation,
} from "../../../../lib/app-hub-display";
import { AppConfigForm } from "../../../../components/app-hub/AppConfigForm";
import { CreatePlacementForm } from "../../../../components/app-hub/CreatePlacementForm";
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
  const canPlacementsManage = canAtBusiness("apps.placements.manage");
  const canPublish = canAtBusiness("apps.publish");
  const configurable =
    canConfigure && detail.status !== "uninstalled" && detail.status !== "suspended";
  const [placementsResult, channelsResult] =
    canManage || canPlacementsManage || canPublish
      ? await Promise.all([
          getAppPlacements(detail.businessId),
          getAppChannels(detail.businessId),
        ])
      : [null, null];
  const placements = (placementsResult?.ok ? placementsResult.data : []).filter(
    (placement) => placement.installationId === detail.id,
  );
  const channels = channelsResult?.ok ? channelsResult.data : [];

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

        {canManage || canPlacementsManage || canPublish ? (
          <section className="bs-card mt-6 p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="bs-kicker">Publishing checklist</p>
                <h2 className="bs-display mt-1 text-3xl">Show Moments on your website</h2>
              </div>
              <Link href="/moments" className="bs-btn bs-btn-light">
                Open Moments
              </Link>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--bs-muted)]">
              Installation, website publication and showing an event gallery are separate steps.
              Complete these in order:
            </p>
            <ol className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                {
                  done: detail.currentConfigVersion !== null,
                  title: "Configure Moments",
                  hint: "Choose default gallery visibility, upload limit, image types and retention.",
                },
                {
                  done: detail.status === "active",
                  title: "Activate the installation",
                  hint: "Installing alone does not publish anything on the website.",
                },
                {
                  done: channels.some((channel) => channel.status === "active"),
                  title: "Register the website channel",
                  hint: "Connect the storefront and enable the placement capabilities in App channels.",
                },
                {
                  done: placements.some((placement) => placement.status === "published"),
                  title: "Publish a placement",
                  hint: "Create a dedicated page (for example /events) or home-page section, mark it ready and publish.",
                },
              ].map((step, index) => (
                <li
                  key={step.title}
                  className="flex items-start gap-3 rounded-2xl border border-[var(--bs-line)] bg-white/70 p-4"
                >
                  <span
                    aria-hidden
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                      step.done
                        ? "bg-[#edf7f1] text-[#1f6b4a]"
                        : "border border-[var(--bs-line)] bg-white text-[var(--bs-muted)]"
                    }`}
                  >
                    {step.done ? "✓" : index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{step.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
                      {step.hint}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--bs-line)] bg-[#fff8f2] px-4 py-3 text-xs leading-relaxed text-[var(--bs-muted)]">
              <span className="font-semibold text-[var(--bs-ink)]">Finally:</span>
              <span>
                In Moments, create an event, generate its guest upload QR code, approve photos, then
                set the event gallery to <strong>Published</strong> and{" "}
                <strong>Public</strong> so it appears on D Sams and the public gallery.
              </span>
              <Link href="/apps/channels" className="font-semibold text-ember underline underline-offset-2">
                Manage channels
              </Link>
            </div>
          </section>
        ) : null}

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
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  {configSummaryEntries(detail.currentConfig).map((entry) => (
                    <div
                      key={entry.label}
                      className={
                        entry.description
                          ? "rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 sm:col-span-2"
                          : ""
                      }
                    >
                      <dt className="text-xs text-[var(--bs-muted)]">{entry.label}</dt>
                      <dd className="mt-0.5 font-semibold">{entry.value}</dd>
                      {entry.description ? (
                        <dd className="mt-1 text-xs leading-relaxed text-[var(--bs-muted)]">
                          {entry.description}
                        </dd>
                      ) : null}
                    </div>
                  ))}
                </dl>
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
                {detail.events.map((event) => {
                  const presentation = installationEventPresentation(event.eventType, event.detail);
                  return (
                    <li
                      key={event.id}
                      className="border-l-2 border-[var(--bs-line)] pl-3 text-xs"
                    >
                      <p className="font-semibold">{presentation.label}</p>
                      <p className="text-[var(--bs-muted)]">{formatDateTime(event.occurredAt)}</p>
                      {presentation.lines.length > 0 ? (
                        <div className="mt-1 grid gap-1 text-[0.7rem] leading-relaxed text-[var(--bs-muted)]">
                          {presentation.lines.map((line, index) => (
                            <p key={`${event.id}-${index}`}>{line}</p>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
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

        <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="bs-card p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="bs-kicker">Website placements</p>
                <h2 className="bs-display mt-1 text-3xl">Placements for this installation</h2>
              </div>
              <Link href="/apps/channels" className="bs-btn bs-btn-light">
                App channels
              </Link>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
              Placing this application on a channel is separate from installing or activating it.
              Only explicitly ready and published placements are returned to the website adapter.
            </p>
            {placementsResult && !placementsResult.ok ? (
              <p
                role="alert"
                className="mt-4 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
              >
                Placements could not be loaded: {placementsResult.message}
              </p>
            ) : placements.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--bs-muted)]">
                No website placements exist for this installation yet.
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {placements.map((placement) => (
                  <article
                    key={placement.id}
                    className="rounded-2xl border border-[var(--bs-line)] bg-white/70 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="bs-kicker">
                          {placement.placementType.replaceAll("_", " ")} · {placement.channelName}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold">{placement.name}</h3>
                        <p className="mt-1 text-xs text-[var(--bs-muted)]">
                          Configuration v{placement.version}
                          {placement.publishedAt
                            ? ` · Published ${formatDateTime(placement.publishedAt)}`
                            : ""}
                        </p>
                      </div>
                      <StatusPill
                        tone={
                          placement.status === "published"
                            ? "good"
                            : placement.status === "suspended"
                              ? "warn"
                              : placement.status === "ready_for_publication"
                                ? "accent"
                                : "neutral"
                        }
                      >
                        {placement.status}
                      </StatusPill>
                    </div>
                    <div className="mt-3">
                      <Link
                        href={`/apps/placements/${placement.id}`}
                        className="bs-btn bs-btn-light"
                      >
                        Manage placement
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <aside className="bs-card h-fit p-6">
            <p className="bs-kicker">Add a placement</p>
            <h2 className="bs-display mt-1 text-2xl">Prepare a website placement</h2>
            {detail.status === "uninstalled" ? (
              <p className="mt-3 text-sm text-[var(--bs-muted)]">
                Reinstall the application before creating new placements.
              </p>
            ) : !canPlacementsManage ? (
              <p className="mt-3 text-sm text-[var(--bs-muted)]">
                You need apps.placements.manage at this business to create placements.
              </p>
            ) : (
              <div className="mt-4">
                <CreatePlacementForm
                  installationId={detail.id}
                  channels={channels.map((channel) => ({
                    id: channel.id,
                    storefrontName: channel.storefrontName,
                    supportedPlacementTypes: channel.supportedPlacementTypes,
                    status: channel.status,
                  }))}
                />
              </div>
            )}
          </aside>
        </section>
      </div>
    </main>
  );
}
