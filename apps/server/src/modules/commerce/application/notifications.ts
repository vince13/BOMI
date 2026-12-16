import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type {
  CommerceNotificationAttempt,
  CommerceNotificationDetail,
  CommerceNotificationEventCode,
  CommerceNotificationOptOutResult,
  CommerceNotificationPreference,
  CommerceNotificationSettings,
  CommerceNotificationStatus,
  CommerceNotificationSummary,
  CommerceNotificationSuppression,
  CommerceNotificationTemplate,
} from "@bomi/contracts";
import type {
  CommerceNotificationListQuery,
  CommerceNotificationPreferenceQuery,
  CommerceNotificationPreferenceUpdateInput,
  CommerceNotificationSettingsUpdateInput,
  CommerceNotificationSuppressionCreateInput,
  CommerceNotificationSuppressionQuery,
} from "@bomi/validation";
import {
  commerceDatabaseError,
  currentActorId,
  iso,
  isoRequired,
  numberOrZero,
  requireCommercePermission,
} from "./commerce-common";
import {
  keyedRecipientHash,
  maskRecipient,
  notificationRecipientHashSecret,
} from "./notification-crypto";
import {
  assertBuiltInTemplateCatalogueValid,
  builtInTemplateCatalogue,
} from "./notification-templates";

type NotificationRow = {
  [key: string]: unknown;
  id: string;
  storefront_id: string;
  order_public_reference: string;
  event_code: CommerceNotificationEventCode;
  channel: "email" | "sms";
  status: CommerceNotificationStatus;
  recipient_masked: string;
  template_code: string;
  template_version: string;
  attempt_count: number | string;
  max_attempts: number | string;
  requeue_count: number | string;
  next_attempt_at: unknown;
  provider_outcome: string | null;
  safe_error_code: string | null;
  suppressed_reason: string | null;
  sent_at: unknown;
  failed_at: unknown;
  dead_letter_at: unknown;
  cancelled_at: unknown;
  created_at: unknown;
  updated_at: unknown;
};

type NotificationAttemptRow = {
  [key: string]: unknown;
  id: string;
  attempt_no: number | string;
  outcome: string;
  provider_message_id: string | null;
  error_code: string | null;
  retry_after_seconds: number | string | null;
  next_attempt_at: unknown;
  created_at: unknown;
};

function mapNotification(row: NotificationRow): CommerceNotificationSummary {
  return {
    id: row.id,
    storefrontId: row.storefront_id,
    orderReference: row.order_public_reference,
    eventCode: row.event_code,
    channel: row.channel,
    status: row.status,
    recipientMasked: row.recipient_masked,
    templateCode: row.template_code,
    templateVersion: row.template_version,
    attemptCount: numberOrZero(row.attempt_count),
    maxAttempts: numberOrZero(row.max_attempts),
    requeueCount: numberOrZero(row.requeue_count),
    nextAttemptAt: iso(row.next_attempt_at),
    providerOutcome: row.provider_outcome,
    safeErrorCode: row.safe_error_code,
    suppressedReason: row.suppressed_reason,
    sentAt: iso(row.sent_at),
    failedAt: iso(row.failed_at),
    deadLetterAt: iso(row.dead_letter_at),
    cancelledAt: iso(row.cancelled_at),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapAttempt(row: NotificationAttemptRow): CommerceNotificationAttempt {
  return {
    id: row.id,
    attemptNo: numberOrZero(row.attempt_no),
    outcome: row.outcome,
    providerMessageId: row.provider_message_id,
    errorCode: row.error_code,
    retryAfterSeconds:
      row.retry_after_seconds === null || row.retry_after_seconds === undefined
        ? null
        : numberOrZero(row.retry_after_seconds),
    nextAttemptAt: iso(row.next_attempt_at),
    createdAt: isoRequired(row.created_at),
  };
}

const NOTIFICATION_SELECT = `
  SELECT notification.id, notification.storefront_id,
         notification.order_public_reference, notification.event_code,
         notification.channel, notification.status, notification.recipient_masked,
         notification.template_code, notification.template_version,
         notification.attempt_count, notification.max_attempts, notification.requeue_count,
         notification.next_attempt_at, notification.provider_outcome,
         notification.safe_error_code, notification.suppressed_reason,
         notification.sent_at, notification.failed_at, notification.dead_letter_at,
         notification.cancelled_at, notification.created_at, notification.updated_at
    FROM commerce_notifications AS notification
`;

export async function requireAnyNotificationPermission(
  client: SessionQueryClient,
  permissionCode: "commerce.notification.read" | "commerce.notification.operate",
): Promise<void> {
  const membership = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM tenant_memberships AS membership
        WHERE membership.tenant_id = bomi.current_tenant_id()
          AND membership.user_account_id = bomi.current_user_account_id()
          AND membership.status = 'active'
     ) AS allowed`,
  );
  if (membership.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const grant = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM commerce_permission_grants AS access_grant
         JOIN permissions AS permission ON permission.id = access_grant.permission_id
        WHERE access_grant.tenant_id = bomi.current_tenant_id()
          AND access_grant.actor_user_account_id = bomi.current_user_account_id()
          AND permission.code = $1
          AND access_grant.status = 'active'
          AND (
            (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
            OR (access_grant.scope_type = 'business' AND access_grant.scope_id IS NOT NULL)
          )
     ) AS allowed`,
    [permissionCode],
  );
  if (grant.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

async function requireStorefrontPermission(
  client: SessionQueryClient,
  storefrontId: string,
  permissionCode: "commerce.notification.read" | "commerce.notification.operate",
): Promise<string> {
  const membership = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM tenant_memberships AS membership
        WHERE membership.tenant_id = bomi.current_tenant_id()
          AND membership.user_account_id = bomi.current_user_account_id()
          AND membership.status = 'active'
     ) AS allowed`,
  );
  if (membership.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const resolved = await client.query<{ business_id: string | null }>(
    "SELECT bomi.storefront_business_id($1::uuid) AS business_id",
    [storefrontId],
  );
  const businessId = resolved.rows[0]?.business_id ?? null;
  if (!businessId) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(client, permissionCode, businessId);
  return businessId;
}

function notificationDatabaseError(error: unknown): never {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";

  if (code === "P0002") {
    if (message === "storefront_not_found") {
      throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
    }
    if (message === "notification_not_found") {
      throw new ApiException(404, "notification_not_found", "Notification was not found.");
    }
    if (message === "order_not_found") {
      throw new ApiException(404, "order_not_found", "Order was not found in this storefront.");
    }
    if (message === "notification_suppression_not_found") {
      throw new ApiException(
        404,
        "notification_suppression_not_found",
        "Notification suppression was not found.",
      );
    }
    if (message === "customer_not_found") {
      throw new ApiException(404, "notification_not_found", "Customer was not found.");
    }
    throw new ApiException(404, "notification_not_found", "Notification record was not found.");
  }
  if (code === "P0001") {
    if (message === "notification_not_retryable") {
      throw new ApiException(
        409,
        "notification_not_retryable",
        "This notification cannot be retried.",
      );
    }
    if (message === "notification_not_cancellable") {
      throw new ApiException(
        409,
        "notification_not_cancellable",
        "This notification cannot be cancelled.",
      );
    }
    if (message === "notification_suppression_protected") {
      throw new ApiException(
        409,
        "notification_suppression_protected",
        "Only manual suppressions can be changed by an operator.",
      );
    }
    if (message === "notification_suppression_not_active") {
      throw new ApiException(
        409,
        "notification_suppression_not_active",
        "This suppression is no longer active.",
      );
    }
    throw new ApiException(409, "commerce_conflict", "The notification record cannot be changed.");
  }
  if (code === "23514" && message === "notification_setting_invalid") {
    throw new ApiException(
      400,
      "notification_setting_invalid",
      "At least one delivery channel must be enabled before notifications can be enabled.",
    );
  }
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  commerceDatabaseError(error, "Notification request is not valid for the current records.");
}

export async function listNotifications(
  client: SessionQueryClient,
  query: CommerceNotificationListQuery,
): Promise<CommerceNotificationSummary[]> {
  if (query.storefrontId) {
    await requireStorefrontPermission(client, query.storefrontId, "commerce.notification.read");
  } else {
    await requireAnyNotificationPermission(client, "commerce.notification.read");
  }
  const conditions: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    conditions.push(sql.replace("?", `$${params.length}`));
  };
  if (query.storefrontId) add("notification.storefront_id = ?::uuid", query.storefrontId);
  if (query.orderReference) {
    add("notification.order_public_reference = ?", query.orderReference);
  }
  if (query.orderId) add("notification.order_id = ?::uuid", query.orderId);
  if (query.eventType) add("notification.event_code = ?", query.eventType);
  if (query.channel) add("notification.channel = ?", query.channel);
  if (query.status) add("notification.status = ?", query.status);
  if (query.fromDate) add("notification.created_at >= ?::date", query.fromDate);
  if (query.toDate) {
    add("notification.created_at < (?::date + interval '1 day')", query.toDate);
  }
  params.push(query.limit);
  const limitParam = `$${params.length}`;
  params.push(query.offset);
  const offsetParam = `$${params.length}`;
  try {
    const result = await client.query<NotificationRow>(
      `${NOTIFICATION_SELECT}
       ${conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""}
       ORDER BY notification.created_at DESC, notification.id DESC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params,
    );
    return result.rows.map(mapNotification);
  } catch (error) {
    notificationDatabaseError(error);
  }
}

export async function getNotification(
  client: SessionQueryClient,
  notificationId: string,
): Promise<CommerceNotificationDetail> {
  await requireAnyNotificationPermission(client, "commerce.notification.read");
  try {
    const notification = await client.query<NotificationRow>(
      `${NOTIFICATION_SELECT} WHERE notification.id = $1::uuid`,
      [notificationId],
    );
    const row = notification.rows[0];
    if (!row) {
      throw new ApiException(404, "notification_not_found", "Notification was not found.");
    }
    const detail = await client.query<NotificationRow & { customer_id: string | null }>(
      `SELECT notification.customer_id FROM commerce_notifications AS notification
        WHERE notification.id = $1::uuid`,
      [notificationId],
    );
    const attempts = await client.query<NotificationAttemptRow>(
      `SELECT attempt.id, attempt.attempt_no, attempt.outcome,
              attempt.provider_message_id, attempt.error_code,
              attempt.retry_after_seconds, attempt.next_attempt_at, attempt.created_at
         FROM commerce_notification_attempts AS attempt
        WHERE attempt.notification_id = $1::uuid
        ORDER BY attempt.attempt_no, attempt.created_at, attempt.id`,
      [notificationId],
    );
    return {
      ...mapNotification(row),
      customerId: detail.rows[0]?.customer_id ?? null,
      attempts: attempts.rows.map(mapAttempt),
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

export async function retryNotification(client: SessionQueryClient, notificationId: string) {
  try {
    await requireAnyNotificationPermission(client, "commerce.notification.operate");
    const result = await client.query<{
      id: string;
      status: string;
      attempt_count: number | string;
      requeue_count: number | string;
      next_attempt_at: unknown;
    }>("SELECT * FROM bomi.notification_operator_requeue($1::uuid)", [notificationId]);
    const row = result.rows[0];
    if (!row) throw new ApiException(404, "notification_not_found", "Notification was not found.");
    return {
      id: row.id,
      status: row.status,
      attemptCount: numberOrZero(row.attempt_count),
      requeueCount: numberOrZero(row.requeue_count),
      nextAttemptAt: iso(row.next_attempt_at),
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

export async function cancelNotification(client: SessionQueryClient, notificationId: string) {
  try {
    await requireAnyNotificationPermission(client, "commerce.notification.operate");
    const result = await client.query<{
      id: string;
      status: string;
      cancelled_at: unknown;
    }>("SELECT * FROM bomi.notification_operator_cancel($1::uuid)", [notificationId]);
    const row = result.rows[0];
    if (!row) throw new ApiException(404, "notification_not_found", "Notification was not found.");
    return {
      id: row.id,
      status: row.status,
      cancelledAt: iso(row.cancelled_at),
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

function settingsRuntimeFlags() {
  return {
    providerMode: "mock" as const,
    workerConfigured: Boolean(process.env.DATABASE_URL_NOTIFICATION_WORKER?.trim()),
    recipientHashConfigured: notificationRecipientHashSecret() !== null,
  };
}

export async function getNotificationSettings(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<CommerceNotificationSettings> {
  await requireStorefrontPermission(client, storefrontId, "commerce.notification.read");
  try {
    const result = await client.query<{
      id: string;
      storefront_id: string;
      enabled: boolean;
      email_enabled: boolean;
      sms_enabled: boolean;
      updated_at: unknown;
    }>(
      `SELECT settings.id, settings.storefront_id, settings.enabled,
              settings.email_enabled, settings.sms_enabled, settings.updated_at
         FROM commerce_notification_settings AS settings
        WHERE settings.storefront_id = $1::uuid`,
      [storefrontId],
    );
    const row = result.rows[0];
    if (!row) {
      return {
        id: null,
        storefrontId,
        enabled: false,
        emailEnabled: true,
        smsEnabled: false,
        updatedAt: null,
        ...settingsRuntimeFlags(),
      };
    }
    return {
      id: row.id,
      storefrontId: row.storefront_id,
      enabled: row.enabled,
      emailEnabled: row.email_enabled,
      smsEnabled: row.sms_enabled,
      updatedAt: iso(row.updated_at),
      ...settingsRuntimeFlags(),
    };
  } catch (error) {
    notificationDatabaseError(error);
  }
}

export async function updateNotificationSettings(
  client: SessionQueryClient,
  input: CommerceNotificationSettingsUpdateInput,
): Promise<CommerceNotificationSettings> {
  await requireStorefrontPermission(client, input.storefrontId, "commerce.notification.operate");
  try {
    if (input.enabled) {
      // Fail closed if the built-in template/renderer catalogue is not valid.
      try {
        assertBuiltInTemplateCatalogueValid();
      } catch {
        throw new ApiException(
          400,
          "notification_setting_invalid",
          "Built-in notification templates are not available.",
        );
      }
    }
    const result = await client.query<{
      id: string;
      storefront_id: string;
      enabled: boolean;
      email_enabled: boolean;
      sms_enabled: boolean;
      updated_at: unknown;
    }>(
      "SELECT * FROM bomi.notification_operator_set_settings($1::uuid, $2::boolean, $3::boolean, $4::boolean)",
      [input.storefrontId, input.enabled, input.emailEnabled, input.smsEnabled],
    );
    const row = result.rows[0];
    if (!row) throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
    return {
      id: row.id,
      storefrontId: row.storefront_id,
      enabled: row.enabled,
      emailEnabled: row.email_enabled,
      smsEnabled: row.sms_enabled,
      updatedAt: iso(row.updated_at),
      ...settingsRuntimeFlags(),
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

export async function listNotificationPreferences(
  client: SessionQueryClient,
  query: CommerceNotificationPreferenceQuery,
): Promise<CommerceNotificationPreference[]> {
  try {
    const result = await client.query<{
      id: string;
      storefront_id: string;
      customer_id: string;
      customer_masked: string;
      channel: "email" | "sms";
      category: "order_status";
      opted_out: boolean;
      source: "customer_link" | "operator";
      updated_at: unknown;
    }>(
      `SELECT * FROM bomi.notification_operator_list_preferences($1::uuid, $2::uuid, $3::text)`,
      [query.storefrontId, query.customerId ?? null, query.orderReference ?? null],
    );
    return result.rows.map((row) => ({
      id: row.id,
      storefrontId: row.storefront_id,
      customerId: row.customer_id,
      customerMasked: row.customer_masked,
      channel: row.channel,
      category: row.category,
      optedOut: row.opted_out,
      source: row.source,
      updatedAt: isoRequired(row.updated_at),
    }));
  } catch (error) {
    notificationDatabaseError(error);
  }
}

export async function setNotificationPreference(
  client: SessionQueryClient,
  input: CommerceNotificationPreferenceUpdateInput,
) {
  try {
    const result = await client.query<{
      id: string;
      storefront_id: string;
      customer_id: string;
      channel: "email" | "sms";
      category: "order_status";
      opted_out: boolean;
      source: "customer_link" | "operator";
      updated_at: unknown;
    }>(
      `SELECT * FROM bomi.notification_operator_set_preference(
         $1::uuid, $2::uuid, $3::text, $4::text, $5::boolean
       )`,
      [
        input.storefrontId,
        input.customerId,
        input.channel,
        input.category,
        input.optedOut,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(404, "notification_not_found", "Customer preference was not found.");
    }
    return {
      id: row.id,
      storefrontId: row.storefront_id,
      customerId: row.customer_id,
      channel: row.channel,
      category: row.category,
      optedOut: row.opted_out,
      source: row.source,
      updatedAt: isoRequired(row.updated_at),
    };
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

function mapSuppression(row: {
  id: string;
  channel: "email" | "sms";
  recipient_masked: string;
  reason: "hard_bounce" | "complaint" | "manual";
  status: "active" | "revoked";
  created_at: unknown;
  revoked_at: unknown;
}): CommerceNotificationSuppression {
  return {
    id: row.id,
    channel: row.channel,
    recipientMasked: row.recipient_masked,
    reason: row.reason,
    status: row.status,
    createdAt: isoRequired(row.created_at),
    revokedAt: iso(row.revoked_at),
  };
}

export async function listNotificationSuppressions(
  client: SessionQueryClient,
  query: CommerceNotificationSuppressionQuery,
): Promise<CommerceNotificationSuppression[]> {
  const businessId = await requireStorefrontPermission(
    client,
    query.storefrontId,
    "commerce.notification.read",
  );
  const conditions = ["suppression.tenant_id = bomi.current_tenant_id()", "suppression.business_id = $1::uuid"];
  const params: unknown[] = [businessId];
  if (query.channel) {
    params.push(query.channel);
    conditions.push(`suppression.channel = $${params.length}`);
  }
  if (query.status) {
    params.push(query.status);
    conditions.push(`suppression.status = $${params.length}`);
  }
  try {
    const result = await client.query<{
      id: string;
      channel: "email" | "sms";
      recipient_masked: string;
      reason: "hard_bounce" | "complaint" | "manual";
      status: "active" | "revoked";
      created_at: unknown;
      revoked_at: unknown;
    }>(
      `SELECT suppression.id, suppression.channel, suppression.recipient_masked,
              suppression.reason, suppression.status, suppression.created_at,
              suppression.revoked_at
         FROM commerce_notification_suppressions AS suppression
        WHERE ${conditions.join(" AND ")}
        ORDER BY suppression.created_at DESC, suppression.id DESC`,
      params,
    );
    return result.rows.map(mapSuppression);
  } catch (error) {
    notificationDatabaseError(error);
  }
}

export async function createNotificationSuppression(
  client: SessionQueryClient,
  input: CommerceNotificationSuppressionCreateInput,
): Promise<CommerceNotificationSuppression> {
  await requireStorefrontPermission(client, input.storefrontId, "commerce.notification.operate");
  const secret = notificationRecipientHashSecret();
  if (!secret) {
    throw new ApiException(
      503,
      "notification_hash_not_configured",
      "Recipient suppression hashing is not configured.",
    );
  }
  const recipientHash = keyedRecipientHash(input.channel, input.recipient, secret);
  const recipientMasked = maskRecipient(input.channel, input.recipient);
  try {
    // The raw recipient is never persisted, logged, or included in errors.
    const result = await client.query<{
      id: string;
      channel: "email" | "sms";
      recipient_masked: string;
      reason: "hard_bounce" | "complaint" | "manual";
      status: "active" | "revoked";
      created_at: unknown;
      revoked_at: unknown;
    }>(
      `SELECT * FROM bomi.notification_operator_manage_suppression(
         $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::uuid
       )`,
      [
        input.storefrontId,
        input.channel,
        recipientHash,
        recipientMasked,
        input.reason,
        "add",
        null,
      ],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(404, "notification_suppression_not_found", "Suppression was not found.");
    }
    return mapSuppression(row);
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

export async function revokeNotificationSuppression(
  client: SessionQueryClient,
  storefrontId: string,
  suppressionId: string,
): Promise<CommerceNotificationSuppression> {
  await requireStorefrontPermission(client, storefrontId, "commerce.notification.operate");
  try {
    const result = await client.query<{
      id: string;
      channel: "email" | "sms";
      recipient_masked: string;
      reason: "hard_bounce" | "complaint" | "manual";
      status: "active" | "revoked";
      created_at: unknown;
      revoked_at: unknown;
    }>(
      `SELECT * FROM bomi.notification_operator_manage_suppression(
         $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::uuid
       )`,
      [storefrontId, null, null, null, null, "revoke", suppressionId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new ApiException(404, "notification_suppression_not_found", "Suppression was not found.");
    }
    return mapSuppression(row);
  } catch (error) {
    if (error instanceof ApiException) throw error;
    notificationDatabaseError(error);
  }
}

export async function listNotificationTemplates(
  client: SessionQueryClient,
): Promise<CommerceNotificationTemplate[]> {
  await requireAnyNotificationPermission(client, "commerce.notification.read");
  return builtInTemplateCatalogue();
}

export async function publicNotificationOptOut(
  client: SessionQueryClient,
  rawToken: string,
): Promise<CommerceNotificationOptOutResult> {
  const { hashOptOutToken } = await import("./notification-crypto");
  const tokenHash = hashOptOutToken(rawToken);
  try {
    const result = await client.query<{
      result: CommerceNotificationOptOutResult["result"];
      channel: "email" | "sms" | null;
    }>("SELECT * FROM bomi.storefront_notification_opt_out($1::text)", [tokenHash]);
    const row = result.rows[0];
    if (!row) return { result: "invalid", channel: null };
    return { result: row.result, channel: row.channel };
  } catch (error) {
    notificationDatabaseError(error);
  }
}

// Keep imports used by the operator write path explicit for audit/caller assertions.
export async function requireNotificationOperator(client: SessionQueryClient): Promise<string> {
  return currentActorId(client);
}
