import Link from "next/link";
import { listPermissions } from "../../../../../lib/organisation.server";
import { getAppPlacement } from "../../../../../lib/app-hub.server";
import { PlacementActions } from "../../../../../components/app-hub/PlacementActions";
import { PlacementConfigForm } from "../../../../../components/app-hub/PlacementConfigForm";
import { StatusPill } from "../../../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

function statusTone(status: string): "neutral" | "good" | "warn" | "accent" {
  if (status === "published") return "good";
  if (status === "ready_for_publication") return "accent";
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

export default async function AppPlacementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [placement, permissions] = await Promise.all([
    getAppPlacement(id),
    listPermissions(),
  ]);

  if (!placement.ok) {
    return (
      <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto max-w-4xl">
          <Link href="/apps" className="bs-btn bs-btn-light">
            ← Back to App Hub
          </Link>
          <section className="bs-card mt-6 p-8 text-center">
            <StatusPill tone="warn">Placement unavailable</StatusPill>
            <h1 className="bs-display mt-4 text-3xl">This placement is not available.</h1>
            <p className="mt-3 text-sm text-[var(--bs-muted)]">{placement.message}</p>
          </section>
        </div>
      </main>
    );
  }

  const detail = placement.data;
  const permissionList = permissions.ok ? permissions.data : [];
  const canAtBusiness = (code: string) =>
    permissionList.some(
      (permission) =>
        permission.code === code &&
        permission.scope_type === "business" &&
        permission.scope_id === detail.businessId,
    );
  const canManage = canAtBusiness("apps.placements.manage");
  const canPublish = canAtBusiness("apps.publish");
  const configurable =
    canManage && ["draft", "configured", "ready_for_publication", "unpublished"].includes(detail.status);

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap gap-2">
          <Link href="/apps" className="bs-btn bs-btn-light">
            ← App Hub
          </Link>
          <Link href="/apps/channels" className="bs-btn bs-btn-light">
            Application channels
          </Link>
          <Link href={`/apps/${detail.installationId}`} className="bs-btn bs-btn-light">
            Installation
          </Link>
        </div>

        <section className="mt-5 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="bs-kicker">
                {detail.appName} · {detail.channelName}
              </p>
              <h1 className="bs-display mt-1 break-words text-4xl">{detail.name}</h1>
              <p className="mt-2 text-sm text-[var(--bs-muted)]">
                {detail.placementType.replaceAll("_", " ")} · configuration v{detail.version}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={statusTone(detail.status)}>{detail.status}</StatusPill>
              <StatusPill tone="neutral">{detail.appKey}</StatusPill>
            </div>
          </div>
          <div className="mt-6 border-t border-[var(--bs-line)] pt-5">
            <PlacementActions
              placementId={detail.id}
              status={detail.status}
              canManage={canManage}
              canPublish={canPublish}
            />
            <p className="mt-3 text-xs leading-relaxed text-[var(--bs-muted)]">
              Installation, configuration and website publication are independent. Draft and
              configured placements are never returned by the deployment API; unpublishing removes
              the placement from the website without uninstalling the application.
            </p>
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
          <section className="bs-card p-6">
            <p className="bs-kicker">Placement configuration</p>
            <h2 className="bs-display mt-1 text-3xl">Public and internal settings</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bs-muted)]">
              Only the validated public configuration is returned by the signed deployment API.
              Internal settings stay operator-only and are never included in the public contract.
            </p>
            <div className="mt-6">
              {configurable ? (
                <PlacementConfigForm
                  key={`${detail.id}:${detail.version}`}
                  placementId={detail.id}
                  placementType={detail.placementType}
                  initialPublicConfig={detail.publicConfig}
                  initialInternalConfig={detail.internalConfig}
                />
              ) : (
                <p className="rounded-xl border border-[var(--bs-line)] bg-white/70 p-4 text-sm text-[var(--bs-muted)]">
                  {detail.status === "published" || detail.status === "suspended"
                    ? "Suspend or unpublish this placement before changing its configuration."
                    : "You need apps.placements.manage at this business to change the placement configuration."}
                </p>
              )}
            </div>
            {detail.version > 0 ? (
              <div className="mt-8 grid gap-4 border-t border-[var(--bs-line)] pt-5 sm:grid-cols-2">
                <div>
                  <p className="bs-kicker">Public configuration</p>
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-[var(--bs-line)] bg-white/80 p-4 text-xs">
                    {JSON.stringify(detail.publicConfig, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="bs-kicker">Internal configuration</p>
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-[var(--bs-line)] bg-white/80 p-4 text-xs">
                    {JSON.stringify(detail.internalConfig, null, 2)}
                  </pre>
                </div>
              </div>
            ) : null}
          </section>

          <aside className="grid h-fit gap-4">
            <section className="bs-card p-5">
              <p className="bs-kicker">Placement record</p>
              <dl className="mt-3 grid gap-3 text-xs">
                <div>
                  <dt className="text-[var(--bs-muted)]">Application</dt>
                  <dd className="mt-0.5 font-semibold">
                    {detail.appName} · installation {detail.installationStatus}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Channel</dt>
                  <dd className="mt-0.5 font-semibold">{detail.channelName}</dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Published</dt>
                  <dd className="mt-0.5 font-semibold">
                    {detail.publishedAt ? formatDateTime(detail.publishedAt) : "Not published"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--bs-muted)]">Updated</dt>
                  <dd className="mt-0.5 font-semibold">{formatDateTime(detail.updatedAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="bs-card p-5">
              <p className="bs-kicker">Publication history</p>
              <ol className="mt-3 grid gap-3">
                {detail.events.map((event) => (
                  <li key={event.id} className="border-l-2 border-[var(--bs-line)] pl-3 text-xs">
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
                {detail.versions.length === 0 ? (
                  <li className="text-xs text-[var(--bs-muted)]">
                    No configuration saved yet.
                  </li>
                ) : (
                  detail.versions.map((version) => (
                    <li key={version.id} className="text-xs">
                      <span className="font-semibold">v{version.version}</span>{" "}
                      <span className="text-[var(--bs-muted)]">
                        {formatDateTime(version.createdAt)}
                        {version.changeReason ? ` · ${version.changeReason}` : ""}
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
