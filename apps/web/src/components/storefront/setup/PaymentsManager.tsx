"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "../../ToastProvider";
import { StatusPill } from "./SetupPrimitives";
import {
  type BusinessPaymentConnection,
  type PaymentProviderRegistryEntry,
  type StorefrontPaymentSettings,
  connectionStatusTone,
  fetchBusinessPaymentConnectionsClient,
  updateStorefrontPaymentSettingsClient,
} from "../../../lib/commerce-payments";

function formatCapabilitySummary(capabilities: Record<string, unknown>): string {
  const checkoutModes = capabilities.checkoutModes;
  if (Array.isArray(checkoutModes) && checkoutModes.length > 0) {
    return checkoutModes.map((mode) => String(mode).replaceAll("_", " ")).join(", ");
  }
  return "Capabilities defined in registry";
}

function readinessLabel(ready: boolean | undefined): { label: string; tone: "good" | "warn" | "neutral" } {
  if (ready === true) return { label: "Ready", tone: "good" };
  if (ready === false) return { label: "Incomplete", tone: "warn" };
  return { label: "Pending verification", tone: "neutral" };
}

export function PaymentsManager({
  storefrontId,
  businessId,
  businessName,
  registryProviders,
  initialSettings,
  initialConnections,
  connectionsAvailable,
  connectionsMessage,
  canConfigure,
  canConnect,
}: {
  storefrontId: string;
  businessId: string;
  businessName: string;
  registryProviders: PaymentProviderRegistryEntry[];
  initialSettings: StorefrontPaymentSettings;
  initialConnections: BusinessPaymentConnection[];
  connectionsAvailable: boolean;
  connectionsMessage: string;
  canConfigure: boolean;
  canConnect: boolean;
}) {
  const toast = useToast();
  const [settings, setSettings] = useState(initialSettings);
  const [checkoutEnabled, setCheckoutEnabled] = useState(initialSettings.enabled);
  const [connections, setConnections] = useState(initialConnections);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [connectionsError, setConnectionsError] = useState(connectionsAvailable ? "" : connectionsMessage);
  const [savingCheckout, setSavingCheckout] = useState(false);

  const enablementByProvider = useMemo(
    () => new Map(settings.providerEnablements.map((row) => [row.provider, row] as const)),
    [settings.providerEnablements],
  );

  const connectionsByProvider = useMemo(() => {
    const map = new Map<string, BusinessPaymentConnection[]>();
    for (const connection of connections) {
      const list = map.get(connection.provider) ?? [];
      list.push(connection);
      map.set(connection.provider, list);
    }
    return map;
  }, [connections]);

  const activeConnectionCount = connections.filter((row) => row.status === "active").length;
  const enabledProviderCount = settings.providerEnablements.filter((row) => row.enabled).length;

  const refreshConnections = useCallback(async () => {
    setConnectionsLoading(true);
    setConnectionsError("");
    try {
      const rows = await fetchBusinessPaymentConnectionsClient(businessId);
      setConnections(rows);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Connections could not be loaded.";
      const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
      if (status === 404 || status === 501 || status === 503) {
        setConnectionsError(
          "Merchant connection APIs are not available on this environment yet. This section will list business-owned provider links once they are provisioned.",
        );
      } else {
        setConnectionsError(message);
      }
    } finally {
      setConnectionsLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (!connectionsAvailable && connections.length === 0) return;
    if (connectionsAvailable && initialConnections.length === 0) {
      void refreshConnections();
    }
  }, [connectionsAvailable, connections.length, initialConnections.length, refreshConnections]);

  async function saveCheckoutToggle(nextEnabled: boolean) {
    if (!canConfigure) return;
    const preferred =
      settings.preferredProvider ??
      settings.providerEnablements.find((row) => row.enabled)?.provider ??
      registryProviders[0]?.providerKey;
    if (!preferred) {
      toast.error("Choose a preferred provider in storefront enablements before turning payments on.");
      return;
    }
    setSavingCheckout(true);
    try {
      const updated = await updateStorefrontPaymentSettingsClient({
        storefrontId,
        enabled: nextEnabled,
        preferredProvider: preferred,
        providerEnablements: settings.providerEnablements,
      });
      setSettings(updated);
      setCheckoutEnabled(updated.enabled);
      toast.success(
        nextEnabled ? "Checkout payments enabled for this storefront." : "Checkout payments paused.",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Settings could not be saved.";
      toast.error(message);
      setCheckoutEnabled(settings.enabled);
    } finally {
      setSavingCheckout(false);
    }
  }

  return (
    <div className="grid min-w-0 max-w-full gap-6">
      <section className="bs-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="bs-kicker">Payments</p>
          <h2 className="bs-display mt-1 text-3xl">Connect merchants and turn checkout on.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
            Business-owned provider connections live at <strong>{businessName}</strong>. This storefront
            chooses which connections and checkout modes customers see — without storing secrets in the
            browser.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={checkoutEnabled ? "good" : "warn"}>
            {checkoutEnabled ? "Checkout on" : "Checkout off"}
          </StatusPill>
          <StatusPill tone={activeConnectionCount > 0 ? "good" : "neutral"}>
            {activeConnectionCount} active connection{activeConnectionCount === 1 ? "" : "s"}
          </StatusPill>
          <StatusPill tone="accent">
            {enabledProviderCount} enabled provider{enabledProviderCount === 1 ? "" : "s"}
          </StatusPill>
        </div>
      </section>

      <section className="bs-card p-5 sm:p-6" id="connection-status">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="bs-kicker">Connection status</p>
            <h3 className="bs-display mt-1 text-2xl">Business merchant links</h3>
            <p className="mt-2 max-w-2xl text-sm text-[var(--bs-muted)]">
              Each connection is scoped to the business. Storefront enablements reference these links when
              checkout is offered.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="bs-btn bs-btn-light"
              disabled={connectionsLoading}
              onClick={() => void refreshConnections()}
            >
              {connectionsLoading ? "Refreshing…" : "Refresh connections"}
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-primary"
              disabled={!canConnect}
              title={
                canConnect
                  ? "Connection creation will call POST when the API is live"
                  : "Requires commerce.payment.connect on this business"
              }
            >
              Add connection
            </button>
          </div>
        </div>

        {connectionsError ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#d8cfc2] bg-[#fffdf9] p-6 text-sm text-[var(--bs-muted)]">
            {connectionsError}
          </div>
        ) : connections.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#d8cfc2] p-8 text-center">
            <p className="bs-display text-2xl">No merchant connections yet.</p>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--bs-muted)]">
              When connections are created for this business, they will appear here with environment, status,
              and credential readiness indicators.
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-3">
            {connections.map((connection) => {
              const outbound = readinessLabel(connection.outboundReady);
              const webhook = readinessLabel(connection.webhookReady);
              return (
                <article
                  key={connection.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="bs-display text-lg">
                        {connection.displayName ?? connection.provider}
                      </h4>
                      <StatusPill tone={connectionStatusTone(connection.status)}>
                        {connection.status.replaceAll("_", " ")}
                      </StatusPill>
                      <StatusPill tone="neutral">{connection.environment}</StatusPill>
                    </div>
                    <p className="mt-1 text-xs text-[var(--bs-muted)]">
                      Provider {connection.provider}
                      {connection.merchantIdMasked ? ` · ${connection.merchantIdMasked}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <StatusPill tone={outbound.tone}>Outbound {outbound.label}</StatusPill>
                    <StatusPill tone={webhook.tone}>Webhook {webhook.label}</StatusPill>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="bs-card p-5 sm:p-6" id="storefront-enablements">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="bs-kicker">Storefront enablements</p>
            <h3 className="bs-display mt-1 text-2xl">What this storefront accepts</h3>
            <p className="mt-2 max-w-2xl text-sm text-[var(--bs-muted)]">
              Preferred provider and per-provider checkout modes are managed through payment settings.{" "}
              <Link href="#credential-readiness" className="font-semibold text-[var(--bs-accent)]">
                See credential readiness
              </Link>{" "}
              below before enabling paid checkout.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-[#d8cfc2]"
              checked={checkoutEnabled}
              disabled={!canConfigure || savingCheckout}
              onChange={(event) => {
                setCheckoutEnabled(event.target.checked);
                void saveCheckoutToggle(event.target.checked);
              }}
            />
            <span>Payments enabled at checkout</span>
          </label>
        </div>

        {!canConfigure ? (
          <p className="mt-4 text-sm text-[var(--bs-muted)]">
            View-only: your account needs <code className="text-xs">commerce.payment.configure</code> on this
            business to change enablements.
          </p>
        ) : null}

        <div className="mt-5 grid gap-3">
          {settings.providerEnablements.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d8cfc2] p-6 text-sm text-[var(--bs-muted)]">
              No payment providers are enabled. Customers can still place orders when payment is not
              required. Do not turn payments on unless that has been separately authorized.
            </div>
          ) : (
            settings.providerEnablements.map((enablement) => {
              const registry = registryProviders.find((row) => row.providerKey === enablement.provider);
              const linked = connectionsByProvider.get(enablement.provider) ?? [];
              const preferred = settings.preferredProvider === enablement.provider;
              return (
                <article
                  key={enablement.provider}
                  className="rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="bs-display text-lg">
                      {registry?.displayName ?? enablement.provider}
                    </h4>
                    <StatusPill tone={enablement.enabled ? "good" : "neutral"}>
                      {enablement.enabled ? "Enabled" : "Disabled"}
                    </StatusPill>
                    {preferred ? <StatusPill tone="accent">Preferred</StatusPill> : null}
                  </div>
                  <p className="mt-2 text-xs text-[var(--bs-muted)]">
                    {linked.length > 0
                      ? `${linked.length} business connection${linked.length === 1 ? "" : "s"} available`
                      : "No business connection mapped yet — checkout will stay unavailable for this provider."}
                  </p>
                  {enablement.config.checkoutModes ? (
                    <p className="mt-1 text-xs text-[var(--bs-muted)]">
                      Modes:{" "}
                      {Array.isArray(enablement.config.checkoutModes)
                        ? enablement.config.checkoutModes.join(", ")
                        : String(enablement.config.checkoutModes)}
                    </p>
                  ) : null}
                </article>
              );
            })
          )}
        </div>

        <p className="mt-4 text-xs text-[var(--bs-muted)]">
          Payments stay off until a separate authorized payment activation. This storefront can take
          orders with payment not required.
          {settings.updatedAt ? ` Last updated ${new Date(settings.updatedAt).toLocaleString()}` : ""}
        </p>
      </section>

      <section className="bs-card p-5 sm:p-6" id="credential-readiness">
        <p className="bs-kicker">Credential readiness</p>
        <h3 className="bs-display mt-1 text-2xl">Provider registry and secrets posture</h3>
        <p className="mt-2 max-w-2xl text-sm text-[var(--bs-muted)]">
          Registry capabilities show what each adapter supports. Per-business encrypted secrets are stored
          server-side only; connection verify jobs will populate outbound and webhook readiness when INT-01
          connection APIs land.
        </p>
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {registryProviders.length === 0 ? (
            <div className="min-w-0 max-w-full break-words rounded-2xl border border-dashed border-[#d8cfc2] p-6 text-sm text-[var(--bs-muted)]">
              Provider registry could not be loaded. Checkout preview and enablement validation require{" "}
              <code className="break-all text-xs">GET /api/v1/commerce/payments/providers/registry</code>.
            </div>
          ) : (
            registryProviders.map((provider) => {
              const enablement = enablementByProvider.get(provider.providerKey);
              const linked = connectionsByProvider.get(provider.providerKey) ?? [];
              const best = linked.find((row) => row.status === "active") ?? linked[0];
              const outbound = readinessLabel(best?.outboundReady);
              const webhook = readinessLabel(best?.webhookReady);
              return (
                <article
                  key={provider.providerKey}
                  className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-[var(--bs-line)] bg-[#fffdf9] p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="bs-display text-lg">{provider.displayName}</h4>
                      <StatusPill tone={provider.status === "active" ? "good" : "warn"}>
                        {provider.status}
                      </StatusPill>
                      {provider.adapterRegistered ? (
                        <StatusPill tone="neutral">Adapter registered</StatusPill>
                      ) : (
                        <StatusPill tone="warn">Adapter pending</StatusPill>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[var(--bs-muted)]">
                      {formatCapabilitySummary(provider.capabilities)}
                      {enablement
                        ? enablement.enabled
                          ? " · Enabled for this storefront"
                          : " · Disabled for this storefront"
                        : " · Not configured on this storefront"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <StatusPill tone={outbound.tone}>
                      Outbound credentials {outbound.label}
                    </StatusPill>
                    <StatusPill tone={webhook.tone}>Webhook secrets {webhook.label}</StatusPill>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}