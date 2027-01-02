import Link from "next/link";
import { listPermissions } from "../../../../lib/organisation.server";
import {
  getAppChannelAdapters,
  getAppChannels,
  getAppStorefronts,
  loadAppHubBusinessContext,
} from "../../../../lib/app-hub.server";
import { ChannelRegistrationForm } from "../../../../components/app-hub/ChannelRegistrationForm";
import { CapabilityEditor } from "../../../../components/app-hub/CapabilityEditor";
import { StatusPill } from "../../../../components/storefront/setup/SetupPrimitives";

export const dynamic = "force-dynamic";

export default async function AppChannelsPage() {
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
  const canManagePlacements = canAtBusiness("apps.placements.manage");
  const canReadChannels =
    canManagePlacements || canAtBusiness("apps.publish") || canAtBusiness("apps.manage");

  const [channelsRes, adaptersRes, storefrontsRes] =
    context.ok && context.businessId
      ? await Promise.all([
          canReadChannels ? getAppChannels(context.businessId) : Promise.resolve(null),
          canManagePlacements ? getAppChannelAdapters(context.businessId) : Promise.resolve(null),
          canManagePlacements ? getAppStorefronts(context.businessId) : Promise.resolve(null),
        ])
      : [null, null, null];

  const channels = channelsRes?.ok ? channelsRes.data : [];
  const adapters = adaptersRes?.ok ? adaptersRes.data : [];
  const storefronts = storefrontsRes?.ok ? storefrontsRes.data : [];
  const adapterByCode = new Map(adapters.map((adapter) => [adapter.code, adapter]));

  return (
    <main className="bs-shell -mx-4 min-h-screen bg-[#f7f3ec] px-4 pb-16 pt-5 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href="/apps" className="bs-btn bs-btn-light">
          ← Back to App Hub
        </Link>

        <section className="mt-5 rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 sm:p-9">
          <p className="bs-kicker">BOMI App Hub</p>
          <h1 className="bs-display mt-2 text-4xl sm:text-5xl">Application channels</h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Register a business storefront as an application channel, choose its approved adapter
            and declare which placement types it can render. The storefront keeps its own commerce
            configuration and signed credentials.
          </p>
          {context.ok ? (
            <p className="mt-4 text-xs font-semibold text-[var(--bs-muted)]">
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

        {context.ok ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="bs-kicker">Registered channels</p>
                  <h2 className="bs-display mt-1 text-3xl">Channel registry</h2>
                </div>
                <Link href="/apps" className="bs-btn bs-btn-light">
                  Installed applications
                </Link>
              </div>
              {!canReadChannels ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  You need apps.placements.manage, apps.publish or apps.manage at this business to
                  view application channels.
                </p>
              ) : channelsRes && !channelsRes.ok ? (
                <p
                  role="alert"
                  className="mt-5 rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                >
                  Channels could not be loaded: {channelsRes.message}
                </p>
              ) : channels.length === 0 ? (
                <p className="bs-card mt-5 p-6 text-sm text-[var(--bs-muted)]">
                  No application channels are registered for this business yet.
                </p>
              ) : (
                <div className="mt-5 grid gap-4">
                  {channels.map((channel) => {
                    const adapter = adapterByCode.get(channel.adapterCode);
                    return (
                      <article key={channel.id} className="bs-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="bs-kicker">
                              {channel.adapterName} · {channel.channelType}
                            </p>
                            <h3 className="bs-display mt-1 text-2xl">
                              {channel.storefrontName}
                            </h3>
                            <p className="mt-1 text-xs text-[var(--bs-muted)]">
                              {channel.primaryDomain ?? `/store/${channel.storefrontSlug}`}
                            </p>
                          </div>
                          <StatusPill tone={channel.status === "active" ? "good" : "warn"}>
                            {channel.status}
                          </StatusPill>
                        </div>
                        <p className="mt-3 text-xs text-[var(--bs-muted)]">
                          Enabled placement capabilities:{" "}
                          {channel.supportedPlacementTypes.length
                            ? channel.supportedPlacementTypes.join(", ").replaceAll("_", " ")
                            : "none"}
                        </p>
                        {canManagePlacements && adapter ? (
                          <CapabilityEditor
                            channelId={channel.id}
                            supportedPlacementTypes={channel.supportedPlacementTypes}
                            adapterSupportedPlacementTypes={adapter.supportedPlacementTypes}
                          />
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <aside>
              {!canManagePlacements ? (
                <p className="bs-card p-5 text-sm text-[var(--bs-muted)]">
                  You need apps.placements.manage at this business to register channels or change
                  capabilities.
                </p>
              ) : adaptersRes && !adaptersRes.ok ? (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                >
                  Adapters could not be loaded: {adaptersRes.message}
                </p>
              ) : storefrontsRes && !storefrontsRes.ok ? (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                >
                  Storefronts could not be loaded: {storefrontsRes.message}
                </p>
              ) : (
                <ChannelRegistrationForm
                  businessId={context.businessId as string}
                  storefronts={storefronts}
                  adapters={adapters}
                />
              )}
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
