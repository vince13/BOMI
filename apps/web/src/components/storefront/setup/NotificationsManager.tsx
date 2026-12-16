"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "../../ToastProvider";
import { StatusPill } from "./SetupPrimitives";

interface NotificationSummary {
  id: string;
  storefrontId: string;
  orderReference: string;
  eventCode: string;
  channel: "email" | "sms";
  status: string;
  recipientMasked: string;
  templateCode: string;
  templateVersion: string;
  attemptCount: number;
  maxAttempts: number;
  requeueCount: number;
  nextAttemptAt: string | null;
  providerOutcome: string | null;
  safeErrorCode: string | null;
  suppressedReason: string | null;
  sentAt: string | null;
  failedAt: string | null;
  deadLetterAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface NotificationAttempt {
  id: string;
  attemptNo: number;
  outcome: string;
  providerMessageId: string | null;
  errorCode: string | null;
  retryAfterSeconds: number | null;
  nextAttemptAt: string | null;
  createdAt: string;
}

interface NotificationDetail extends NotificationSummary {
  customerId: string | null;
  attempts: NotificationAttempt[];
}

interface NotificationSettings {
  id: string | null;
  storefrontId: string;
  enabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  updatedAt: string | null;
  providerMode: "mock";
  workerConfigured: boolean;
  recipientHashConfigured: boolean;
}

interface NotificationPreference {
  id: string;
  storefrontId: string;
  customerId: string;
  customerMasked: string;
  channel: "email" | "sms";
  category: "order_status";
  optedOut: boolean;
  source: "customer_link" | "operator";
  updatedAt: string;
}

interface NotificationSuppression {
  id: string;
  channel: "email" | "sms";
  recipientMasked: string;
  reason: "hard_bounce" | "complaint" | "manual";
  status: "active" | "revoked";
  createdAt: string;
  revokedAt: string | null;
}

interface NotificationTemplate {
  code: string;
  eventCode: string;
  channel: "email" | "sms";
  version: string;
  name: string;
  description: string;
  sampleSubject: string;
  sampleBody: string;
  preview: string;
}

const EVENT_OPTIONS = [
  "order_placed",
  "status_confirmed",
  "status_preparing",
  "status_ready",
  "status_out_for_delivery",
  "status_completed",
  "status_cancelled",
  "status_rejected",
];
const STATUS_OPTIONS = [
  "queued",
  "processing",
  "sent",
  "retry_scheduled",
  "failed",
  "dead_letter",
  "suppressed",
  "cancelled",
];

async function requestJson<T>(path: string, method: "GET" | "POST" | "PUT", body?: unknown): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (method !== "GET") {
    headers["content-type"] = "application/json";
    headers["x-bomi-request"] = "1";
  }
  const response = await fetch(path, {
    method,
    headers,
    cache: "no-store",
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const payload = (await response.json().catch(() => null)) as
    | { message?: string; code?: string }
    | T
    | null;
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : "The request could not be completed.";
    throw new Error(message);
  }
  return payload as T;
}

export function NotificationsManager({
  storefrontId,
  initialSettings,
  initialNotifications,
  templates,
  initialPreferences,
  initialSuppressions,
  canOperate,
}: {
  storefrontId: string;
  initialSettings: NotificationSettings;
  initialNotifications: NotificationSummary[];
  templates: NotificationTemplate[];
  initialPreferences: NotificationPreference[];
  initialSuppressions: NotificationSuppression[];
  canOperate: boolean;
}) {
  const toast = useToast();
  const [operateAllowed, setOperateAllowed] = useState(canOperate);
  const [settings, setSettings] = useState(initialSettings);
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [emailEnabled, setEmailEnabled] = useState(initialSettings.emailEnabled);
  const [smsEnabled, setSmsEnabled] = useState(initialSettings.smsEnabled);
  const [savingSettings, setSavingSettings] = useState(false);

  const [notifications, setNotifications] = useState(initialNotifications);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [filterReference, setFilterReference] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterChannel, setFilterChannel] = useState("");
  const [filterEvent, setFilterEvent] = useState("");
  const [selected, setSelected] = useState<NotificationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/bomi/operational/effective-permissions", {
          headers: { accept: "application/json" },
        });
        if (!response.ok || cancelled) return;
        const permissions = (await response.json()) as Array<{ code: string }>;
        if (cancelled) return;
        setOperateAllowed(
          permissions.some((permission) => permission.code === "commerce.notification.operate"),
        );
      } catch {
        if (!cancelled) setOperateAllowed(canOperate);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canOperate]);
  const [actionBusy, setActionBusy] = useState(false);

  const [preferences, setPreferences] = useState(initialPreferences);
  const [preferenceReference, setPreferenceReference] = useState("");
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [preferenceCustomerId, setPreferenceCustomerId] = useState("");
  const [preferenceChannel, setPreferenceChannel] = useState<"email" | "sms">("email");
  const [preferenceOptedOut, setPreferenceOptedOut] = useState(true);

  const [suppressions, setSuppressions] = useState(initialSuppressions);
  const [suppressionChannel, setSuppressionChannel] = useState<"email" | "sms">("email");
  const [suppressionRecipient, setSuppressionRecipient] = useState("");
  const [suppressionBusy, setSuppressionBusy] = useState(false);

  const workerWarning = !settings.workerConfigured;
  const hashWarning = !settings.recipientHashConfigured;

  const listQuery = useMemo(() => {
    const params = new URLSearchParams({ storefrontId, limit: "50" });
    if (filterReference.trim()) params.set("orderReference", filterReference.trim());
    if (filterStatus) params.set("status", filterStatus);
    if (filterChannel) params.set("channel", filterChannel);
    if (filterEvent) params.set("eventType", filterEvent);
    return params.toString();
  }, [storefrontId, filterReference, filterStatus, filterChannel, filterEvent]);

  const reloadNotifications = useCallback(async () => {
    setListLoading(true);
    setListError("");
    try {
      const rows = await requestJson<NotificationSummary[]>(
        `/api/bomi/commerce/notifications?${listQuery}`,
        "GET",
      );
      setNotifications(rows);
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Notifications could not be loaded.");
    } finally {
      setListLoading(false);
    }
  }, [listQuery]);

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operateAllowed) return;
    if (enabled && !settings.enabled) {
      const confirmed = window.confirm(
        "Enable order-status notifications in mock mode? No real emails or SMS messages will be sent.",
      );
      if (!confirmed) return;
    }
    setSavingSettings(true);
    try {
      const updated = await requestJson<NotificationSettings>(
        "/api/bomi/commerce/notifications/settings",
        "PUT",
        { storefrontId, enabled, emailEnabled, smsEnabled },
      );
      setSettings(updated);
      setEnabled(updated.enabled);
      setEmailEnabled(updated.emailEnabled);
      setSmsEnabled(updated.smsEnabled);
      toast.success("Notification settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function openDetail(id: string) {
    setDetailLoading(true);
    try {
      const detail = await requestJson<NotificationDetail>(
        `/api/bomi/commerce/notifications/${encodeURIComponent(id)}`,
        "GET",
      );
      setSelected(detail);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Notification detail could not be loaded.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function notificationAction(id: string, action: "retry" | "cancel") {
    if (!operateAllowed) return;
    const confirmed = window.confirm(
      action === "retry"
        ? "Requeue this notification for another bounded delivery attempt?"
        : "Cancel this queued notification? It will not be sent.",
    );
    if (!confirmed) return;
    setActionBusy(true);
    try {
      await requestJson(
        `/api/bomi/commerce/notifications/${encodeURIComponent(id)}/${action}`,
        "POST",
        {},
      );
      toast.success(action === "retry" ? "Notification requeued." : "Notification cancelled.");
      await reloadNotifications();
      await openDetail(id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The action could not be completed.");
      await reloadNotifications();
    } finally {
      setActionBusy(false);
    }
  }

  async function reloadPreferences() {
    try {
      const params = new URLSearchParams({ storefrontId });
      if (preferenceReference.trim()) params.set("orderReference", preferenceReference.trim());
      const rows = await requestJson<NotificationPreference[]>(
        `/api/bomi/commerce/notifications/preferences?${params.toString()}`,
        "GET",
      );
      setPreferences(rows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Preferences could not be loaded.");
    }
  }

  async function setPreference(input: {
    customerId: string;
    channel: "email" | "sms";
    optedOut: boolean;
  }) {
    if (!operateAllowed) return;
    setPreferenceBusy(true);
    try {
      await requestJson("/api/bomi/commerce/notifications/preferences", "PUT", {
        storefrontId,
        customerId: input.customerId,
        channel: input.channel,
        category: "order_status",
        optedOut: input.optedOut,
      });
      toast.success("Customer notification preference updated.");
      await reloadPreferences();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Preference could not be saved.");
    } finally {
      setPreferenceBusy(false);
    }
  }

  async function reloadSuppressions() {
    try {
      const rows = await requestJson<NotificationSuppression[]>(
        `/api/bomi/commerce/notifications/suppressions?storefrontId=${encodeURIComponent(storefrontId)}`,
        "GET",
      );
      setSuppressions(rows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Suppressions could not be loaded.");
    }
  }

  async function addSuppression(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operateAllowed) return;
    setSuppressionBusy(true);
    try {
      const created = await requestJson<NotificationSuppression>(
        "/api/bomi/commerce/notifications/suppressions",
        "POST",
        {
          storefrontId,
          channel: suppressionChannel,
          recipient: suppressionRecipient,
          reason: "manual",
        },
      );
      setSuppressionRecipient("");
      setSuppressions((rows) => [created, ...rows]);
      toast.success("Manual suppression added.");
      await reloadSuppressions();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Suppression could not be added.");
    } finally {
      setSuppressionBusy(false);
    }
  }

  async function revokeSuppression(id: string) {
    if (!operateAllowed) return;
    if (!window.confirm("Revoke this manual suppression? Future sends may reach this recipient.")) {
      return;
    }
    setSuppressionBusy(true);
    try {
      const updated = await requestJson<NotificationSuppression>(
        `/api/bomi/commerce/notifications/suppressions/${encodeURIComponent(id)}/revoke`,
        "POST",
        { storefrontId },
      );
      setSuppressions((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
      toast.success("Manual suppression revoked.");
      await reloadSuppressions();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Suppression could not be revoked.");
    } finally {
      setSuppressionBusy(false);
    }
  }

  return (
    <div className="grid gap-6">
      <section
        className="bs-card p-5 sm:p-6"
        data-testid="notifications-banner"
        aria-label="Notification provider mode"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="bs-kicker">Delivery mode</p>
            <h2 className="bs-display mt-1 text-2xl sm:text-3xl">
              Mock only — no real messages are sent.
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--bs-muted)]">
              Order-status email and SMS notifications are simulated in server memory. Mock
              attempts never contact an external provider and do not prove delivery.
            </p>
          </div>
          <StatusPill tone="accent">mock</StatusPill>
        </div>
        {workerWarning || hashWarning ? (
          <div className="mt-4 grid gap-2 rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs leading-relaxed text-[#8a5a12]">
            {workerWarning ? (
              <p data-testid="worker-not-configured">
                Worker is not configured: queued notifications stay pending until a dedicated worker
                with its own database credential and recipient hash secret is running. Orders still
                commit with durable intents while notifications are enabled.
              </p>
            ) : null}
            {hashWarning ? (
              <p data-testid="hash-not-configured">
                Recipient hash secret is not configured on the API server; manual suppressions and
                worker sending are unavailable.
              </p>
            ) : null}
          </div>
        ) : null}
        {!operateAllowed ? (
          <p className="mt-3 text-xs font-medium text-[var(--bs-muted)]">
            Read-only access: changing settings, retrying, cancelling, preferences and suppressions
            requires the commerce.notification.operate permission.
          </p>
        ) : null}
      </section>

      <section className="bs-card p-5 sm:p-6" data-testid="notifications-settings-card">
        <p className="bs-kicker">Settings</p>
        <h2 className="bs-display mt-1 text-2xl">Order-status notification switches.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
          Notifications are off by default. Enabling applies only to future order and status
          transitions for published order events. Disabling does not delete existing records.
        </p>
        <form onSubmit={saveSettings} className="mt-5 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-start gap-3 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-sm">
              <input
                type="checkbox"
                data-testid="notification-enabled"
                checked={enabled}
                disabled={!operateAllowed || savingSettings}
                onChange={(event) => setEnabled(event.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                <span className="block font-semibold">Enabled</span>
                <span className="block text-xs text-[var(--bs-muted)]">Capture future intents</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-sm">
              <input
                type="checkbox"
                data-testid="notification-email-enabled"
                checked={emailEnabled}
                disabled={!operateAllowed || savingSettings}
                onChange={(event) => setEmailEnabled(event.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                <span className="block font-semibold">Email (mock)</span>
                <span className="block text-xs text-[var(--bs-muted)]">Built-in email template</span>
              </span>
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-sm">
              <input
                type="checkbox"
                data-testid="notification-sms-enabled"
                checked={smsEnabled}
                disabled={!operateAllowed || savingSettings}
                onChange={(event) => setSmsEnabled(event.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                <span className="block font-semibold">SMS (mock)</span>
                <span className="block text-xs text-[var(--bs-muted)]">Built-in SMS copy</span>
              </span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="bs-btn bs-btn-primary"
              data-testid="notification-save-settings"
              disabled={!operateAllowed || savingSettings}
            >
              {savingSettings ? "Saving…" : "Save settings"}
            </button>
            <span className="text-xs text-[var(--bs-muted)]">
              {settings.updatedAt
                ? `Last updated ${new Date(settings.updatedAt).toLocaleString()}`
                : "No settings saved yet — disabled by default."}
            </span>
          </div>
        </form>
      </section>

      <section className="bs-card p-5 sm:p-6" data-testid="notifications-list-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="bs-kicker">Delivery log</p>
            <h2 className="bs-display mt-1 text-2xl">Redacted notification records.</h2>
          </div>
          <button
            type="button"
            className="bs-btn bs-btn-light"
            onClick={() => void reloadNotifications()}
            disabled={listLoading}
          >
            {listLoading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label>
            <span className="bs-label">Order reference</span>
            <input
              className="bs-input"
              value={filterReference}
              onChange={(event) => setFilterReference(event.target.value.toUpperCase())}
              placeholder="ORD-1A2B3C4D"
            />
          </label>
          <label>
            <span className="bs-label">Status</span>
            <select
              className="bs-select"
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="bs-label">Channel</span>
            <select
              className="bs-select"
              value={filterChannel}
              onChange={(event) => setFilterChannel(event.target.value)}
            >
              <option value="">All channels</option>
              <option value="email">email</option>
              <option value="sms">sms</option>
            </select>
          </label>
          <label>
            <span className="bs-label">Event</span>
            <select
              className="bs-select"
              value={filterEvent}
              onChange={(event) => setFilterEvent(event.target.value)}
            >
              <option value="">All events</option>
              {EVENT_OPTIONS.map((eventCode) => (
                <option key={eventCode} value={eventCode}>
                  {eventCode}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-3">
          <button
            type="button"
            className="bs-btn bs-btn-light"
            onClick={() => void reloadNotifications()}
            disabled={listLoading}
          >
            Apply filters
          </button>
        </div>
        {listError ? (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            {listError}
          </p>
        ) : null}
        {notifications.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#d8cfc2] p-8 text-center">
            <p className="bs-display text-2xl">No notification records yet.</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--bs-muted)]">
              Enable notifications and place or update an order to capture a durable intent. Mock
              worker processing appears here with masked recipients only.
            </p>
          </div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm" data-testid="notifications-list">
              <thead>
                <tr className="border-b border-[var(--bs-line)] text-xs uppercase tracking-wider text-[var(--bs-muted)]">
                  <th className="px-2 py-2">Order</th>
                  <th className="px-2 py-2">Event</th>
                  <th className="px-2 py-2">Channel</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Recipient</th>
                  <th className="px-2 py-2">Attempts</th>
                  <th className="px-2 py-2">Created</th>
                  <th className="px-2 py-2">Detail</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((row) => (
                  <tr key={row.id} className="border-b border-[var(--bs-line)] align-top" data-testid="notification-row">
                    <td className="px-2 py-2 font-medium">{row.orderReference}</td>
                    <td className="px-2 py-2">{row.eventCode}</td>
                    <td className="px-2 py-2">{row.channel}</td>
                    <td className="px-2 py-2">{row.status}</td>
                    <td className="px-2 py-2">{row.recipientMasked}</td>
                    <td className="px-2 py-2">
                      {row.attemptCount}/{row.maxAttempts}
                      {row.requeueCount > 0 ? ` · requeue ${row.requeueCount}/3` : ""}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        className="bs-btn bs-btn-light"
                        onClick={() => void openDetail(row.id)}
                        disabled={detailLoading}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selected ? (
          <div className="mt-5 rounded-2xl border border-[var(--bs-line)] bg-white/70 p-4" data-testid="notification-detail">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="bs-kicker">Detail</p>
                <h3 className="bs-display mt-1 text-xl">
                  {selected.orderReference} · {selected.eventCode} · {selected.channel}
                </h3>
                <p className="mt-1 text-xs text-[var(--bs-muted)]">
                  Template {selected.templateCode} v{selected.templateVersion} · Recipient{" "}
                  {selected.recipientMasked}
                </p>
              </div>
              <StatusPill tone={selected.status === "sent" ? "good" : "neutral"}>
                {selected.status}
              </StatusPill>
            </div>
            <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-[var(--bs-muted)]">Safe error code</dt>
                <dd>{selected.safeErrorCode ?? "—"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--bs-muted)]">Provider outcome</dt>
                <dd>{selected.providerOutcome ?? "—"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--bs-muted)]">Suppressed reason</dt>
                <dd>{selected.suppressedReason ?? "—"}</dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--bs-muted)]">Next attempt</dt>
                <dd>
                  {selected.nextAttemptAt
                    ? new Date(selected.nextAttemptAt).toLocaleString()
                    : "—"}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="bs-btn bs-btn-primary"
                data-testid="notification-retry"
                disabled={
                  !operateAllowed ||
                  actionBusy ||
                  !["failed", "dead_letter"].includes(selected.status) ||
                  selected.requeueCount >= 3
                }
                onClick={() => void notificationAction(selected.id, "retry")}
              >
                Retry
              </button>
              <button
                type="button"
                className="bs-btn bs-btn-light"
                data-testid="notification-cancel"
                disabled={
                  !operateAllowed ||
                  actionBusy ||
                  !["queued", "retry_scheduled"].includes(selected.status)
                }
                onClick={() => void notificationAction(selected.id, "cancel")}
              >
                Cancel
              </button>
            </div>
            <div className="mt-4">
              <p className="bs-label">Attempt history</p>
              {selected.attempts.length === 0 ? (
                <p className="text-xs text-[var(--bs-muted)]">No attempts recorded yet.</p>
              ) : (
                <ul className="grid gap-2">
                  {selected.attempts.map((attempt) => (
                    <li
                      key={attempt.id}
                      className="rounded-lg border border-[var(--bs-line)] bg-[#fffdf9] p-2 text-xs"
                    >
                      Attempt {attempt.attemptNo} · {attempt.outcome}
                      {attempt.errorCode ? ` · ${attempt.errorCode}` : ""}
                      {attempt.retryAfterSeconds !== null
                        ? ` · retry after ${attempt.retryAfterSeconds}s`
                        : ""}
                      {" · "}
                      {new Date(attempt.createdAt).toLocaleString()}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </section>

      <section className="bs-card p-5 sm:p-6" data-testid="notifications-preferences-card">
        <p className="bs-kicker">Preferences</p>
        <h2 className="bs-display mt-1 text-2xl">Transactional order-status preferences.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
          Separate from legal and marketing consent. Opting a customer out suppresses that channel
          for future order-status notifications; it never changes marketing consent.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1">
            <span className="bs-label">Filter by order reference</span>
            <input
              className="bs-input"
              value={preferenceReference}
              onChange={(event) => setPreferenceReference(event.target.value.toUpperCase())}
              placeholder="ORD-1A2B3C4D"
            />
          </label>
          <button
            type="button"
            className="bs-btn bs-btn-light"
            onClick={() => void reloadPreferences()}
            disabled={preferenceBusy}
          >
            Look up
          </button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm" data-testid="preferences-list">
            <thead>
              <tr className="border-b border-[var(--bs-line)] text-xs uppercase tracking-wider text-[var(--bs-muted)]">
                <th className="px-2 py-2">Customer</th>
                <th className="px-2 py-2">Channel</th>
                <th className="px-2 py-2">Preference</th>
                <th className="px-2 py-2">Source</th>
                <th className="px-2 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {preferences.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-4 text-sm text-[var(--bs-muted)]">
                    No saved preferences for this storefront yet.
                  </td>
                </tr>
              ) : (
                preferences.map((row) => (
                  <tr key={row.id} className="border-b border-[var(--bs-line)]">
                    <td className="px-2 py-2">{row.customerMasked}</td>
                    <td className="px-2 py-2">{row.channel}</td>
                    <td className="px-2 py-2">{row.optedOut ? "Opted out" : "Allowed"}</td>
                    <td className="px-2 py-2">{row.source}</td>
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        className="bs-btn bs-btn-light"
                        disabled={!operateAllowed || preferenceBusy}
                        onClick={() =>
                          void setPreference({
                            customerId: row.customerId,
                            channel: row.channel,
                            optedOut: !row.optedOut,
                          })
                        }
                      >
                        {row.optedOut ? "Allow" : "Opt out"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <form
          className="mt-4 grid gap-3 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 sm:grid-cols-[1fr_140px_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            void setPreference({
              customerId: preferenceCustomerId.trim(),
              channel: preferenceChannel,
              optedOut: preferenceOptedOut,
            });
          }}
        >
          <label>
            <span className="bs-label">Customer ID</span>
            <input
              className="bs-input"
              value={preferenceCustomerId}
              onChange={(event) => setPreferenceCustomerId(event.target.value)}
              placeholder="UUID"
              required
              pattern="[0-9a-fA-F-]{36}"
            />
          </label>
          <label>
            <span className="bs-label">Channel</span>
            <select
              className="bs-select"
              value={preferenceChannel}
              onChange={(event) => setPreferenceChannel(event.target.value as "email" | "sms")}
            >
              <option value="email">email</option>
              <option value="sms">sms</option>
            </select>
          </label>
          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={preferenceOptedOut}
                onChange={(event) => setPreferenceOptedOut(event.target.checked)}
              />
              Opted out
            </label>
            <button
              type="submit"
              className="bs-btn bs-btn-primary"
              disabled={!operateAllowed || preferenceBusy}
            >
              Save preference
            </button>
          </div>
        </form>
      </section>

      <section className="bs-card p-5 sm:p-6" data-testid="notifications-suppressions-card">
        <p className="bs-kicker">Suppressions</p>
        <h2 className="bs-display mt-1 text-2xl">Recipient suppression list.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
          Recipients are stored only as a keyed hash and a masked hint. Adding a manual suppression
          never stores or logs the raw address. Provider suppressions cannot be changed here.
        </p>
        <form onSubmit={addSuppression} className="mt-4 grid gap-3 sm:grid-cols-[140px_1fr_auto]">
          <label>
            <span className="bs-label">Channel</span>
            <select
              className="bs-select"
              value={suppressionChannel}
              onChange={(event) => setSuppressionChannel(event.target.value as "email" | "sms")}
            >
              <option value="email">email</option>
              <option value="sms">sms</option>
            </select>
          </label>
          <label>
            <span className="bs-label">Recipient (hashed server-side)</span>
            <input
              className="bs-input"
              data-testid="suppression-recipient"
              type={suppressionChannel === "email" ? "email" : "tel"}
              value={suppressionRecipient}
              onChange={(event) => setSuppressionRecipient(event.target.value)}
              placeholder={suppressionChannel === "email" ? "name@example.test" : "+2348000000000"}
              autoComplete="off"
              required
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="bs-btn bs-btn-primary w-full"
              disabled={!operateAllowed || suppressionBusy || !settings.recipientHashConfigured}
            >
              Add suppression
            </button>
          </div>
        </form>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm" data-testid="suppressions-list">
            <thead>
              <tr className="border-b border-[var(--bs-line)] text-xs uppercase tracking-wider text-[var(--bs-muted)]">
                <th className="px-2 py-2">Recipient</th>
                <th className="px-2 py-2">Channel</th>
                <th className="px-2 py-2">Reason</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Created</th>
                <th className="px-2 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {suppressions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-2 py-4 text-sm text-[var(--bs-muted)]">
                    No suppressions recorded.
                  </td>
                </tr>
              ) : (
                suppressions.map((row) => (
                  <tr key={row.id} className="border-b border-[var(--bs-line)]">
                    <td className="px-2 py-2">{row.recipientMasked}</td>
                    <td className="px-2 py-2">{row.channel}</td>
                    <td className="px-2 py-2">{row.reason}</td>
                    <td className="px-2 py-2">{row.status}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-2 py-2">
                      {row.reason === "manual" && row.status === "active" ? (
                        <button
                          type="button"
                          className="bs-btn bs-btn-light"
                          disabled={!operateAllowed || suppressionBusy}
                          onClick={() => void revokeSuppression(row.id)}
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--bs-muted)]">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bs-card p-5 sm:p-6" data-testid="notifications-templates-card">
        <p className="bs-kicker">Built-in templates</p>
        <h2 className="bs-display mt-1 text-2xl">Read-only catalogue and samples.</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--bs-muted)]">
          Built-in templates only — editing, publishing and test sends are deferred. Samples use
          synthetic data and never call a provider.
        </p>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {templates.map((template) => (
            <article
              key={`${template.code}-${template.eventCode}`}
              className="rounded-xl border border-[var(--bs-line)] bg-white/70 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{template.name}</h3>
                <StatusPill tone="neutral">
                  {template.code} v{template.version}
                </StatusPill>
              </div>
              <p className="mt-1 text-xs text-[var(--bs-muted)]">{template.description}</p>
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--bs-line)] bg-[#fffdf9] p-3 text-xs leading-relaxed">
                {template.preview}
              </pre>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
