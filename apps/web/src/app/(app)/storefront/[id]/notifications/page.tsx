import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { listPermissions } from "../../../../../lib/organisation.server";
import { NotificationsManager } from "../../../../../components/storefront/setup/NotificationsManager";

export const dynamic = "force-dynamic";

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

export default async function StorefrontNotificationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const encodedId = encodeURIComponent(id);
  const [settingsResult, notificationsResult, templatesResult, preferencesResult, suppressionsResult, permissionsResult] =
    await Promise.all([
      apiGet<NotificationSettings>(
        `/api/v1/commerce/notifications/settings?storefrontId=${encodedId}`,
      ),
      apiGet<NotificationSummary[]>(
        `/api/v1/commerce/notifications?storefrontId=${encodedId}&limit=50`,
      ),
      apiGet<NotificationTemplate[]>("/api/v1/commerce/notifications/templates"),
      apiGet<NotificationPreference[]>(
        `/api/v1/commerce/notifications/preferences?storefrontId=${encodedId}`,
      ),
      apiGet<NotificationSuppression[]>(
        `/api/v1/commerce/notifications/suppressions?storefrontId=${encodedId}`,
      ),
      listPermissions(),
    ]);

  if (!settingsResult.ok) {
    const denied = settingsResult.status === 403;
    return (
      <section className="bs-card p-8 text-center">
        <h2 className="bs-display text-3xl">
          {denied ? "Notifications access is restricted." : "Notifications are unavailable."}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--bs-muted)]">
          {denied
            ? "Your account needs the commerce.notification.read permission scoped to this storefront's business or tenant."
            : settingsResult.message}
        </p>
        <Link href={`/storefront/${encodedId}`} className="bs-btn bs-btn-primary mt-5">
          Back to storefront
        </Link>
      </section>
    );
  }

  const permissions = permissionsResult.ok ? permissionsResult.data : [];
  const canOperate = permissions.some(
    (permission) => permission.code === "commerce.notification.operate",
  );

  return (
    <NotificationsManager
      storefrontId={id}
      initialSettings={settingsResult.data}
      initialNotifications={notificationsResult.ok ? notificationsResult.data : []}
      templates={templatesResult.ok ? templatesResult.data : []}
      initialPreferences={preferencesResult.ok ? preferencesResult.data : []}
      initialSuppressions={suppressionsResult.ok ? suppressionsResult.data : []}
      canOperate={canOperate}
    />
  );
}
