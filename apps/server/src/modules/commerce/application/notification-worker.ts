import { structuredLog } from "../../../infrastructure/observability/structured-log";
import type {
  NotificationAdapters,
  NotificationSendResult,
} from "./notification-adapters";
import {
  generateOptOutToken,
  hashOptOutToken,
  keyedRecipientHash,
  notificationRecipientHashSecret,
} from "./notification-crypto";
import {
  NOTIFICATION_TEMPLATE_VERSION,
  buildTemplateVariables,
  renderNotificationTemplate,
} from "./notification-templates";

export interface NotificationWorkerQueryClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

export interface NotificationWorkerOptions {
  client: NotificationWorkerQueryClient;
  recipientHashSecret: string;
  adapters: NotificationAdapters;
  leaseSeconds?: number;
  batchSize?: number;
  optOutExpiryDays?: number;
  publicWebOrigin?: string;
  tokenGenerator?: () => string;
  now?: () => Date;
}

export interface NotificationWorkerRunSummary {
  reaped: number;
  claimed: number;
  sent: number;
  retryScheduled: number;
  failed: number;
  deadLetter: number;
  suppressed: number;
  skipped: number;
  stale: number;
}

interface ClaimedNotification {
  [key: string]: unknown;
  notification_id: string;
  lease_token: string;
  attempt_no: number | string;
}

interface NotificationContextRow {
  [key: string]: unknown;
  notification_id: string;
  event_code: string;
  channel: "email" | "sms";
  template_code: string;
  template_version: string;
  order_public_reference: string;
  storefront_display_name: string;
  storefront_slug: string;
  support_contact: unknown;
  recipient_address: string | null;
  recipient_masked: string;
}

function normalizeOrigin(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "http://127.0.0.1:3100";
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "http://127.0.0.1:3100";
    }
    return url.origin;
  } catch {
    return "http://127.0.0.1:3100";
  }
}

function parseBoundedInteger(
  raw: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number | null {
  if (raw === undefined || raw.trim() === "") return fallback;
  if (!/^\d+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) return null;
  return value;
}

export interface NotificationWorkerConfig {
  connectionString: string;
  recipientHashSecret: string;
  leaseSeconds: number;
  batchSize: number;
  pollMs: number;
  optOutExpiryDays: number;
  publicWebOrigin: string;
}

export type NotificationWorkerConfigResult =
  | { ok: true; config: NotificationWorkerConfig }
  | { ok: false; reason: string };

/**
 * Reads only the dedicated worker credential environment variable.
 * It never falls back to DATABASE_URL, DATABASE_URL_APP or any request credential.
 */
export function resolveNotificationWorkerConfig(
  env: Record<string, string | undefined> = process.env,
): NotificationWorkerConfigResult {
  const connectionString = env.DATABASE_URL_NOTIFICATION_WORKER?.trim() ?? "";
  if (!connectionString) {
    return { ok: false, reason: "worker_database_not_configured" };
  }
  const recipientHashSecret = notificationRecipientHashSecret(env);
  if (!recipientHashSecret) {
    return { ok: false, reason: "recipient_hash_secret_not_configured" };
  }
  const leaseSeconds = parseBoundedInteger(
    env.NOTIFICATION_WORKER_LEASE_SECONDS,
    120,
    60,
    900,
  );
  const batchSize = parseBoundedInteger(env.NOTIFICATION_WORKER_BATCH_SIZE, 20, 1, 100);
  const pollMs = parseBoundedInteger(env.NOTIFICATION_WORKER_POLL_MS, 5_000, 50, 60_000);
  const optOutExpiryDays = parseBoundedInteger(
    env.NOTIFICATION_OPT_OUT_EXPIRY_DAYS,
    30,
    1,
    90,
  );
  if (
    leaseSeconds === null ||
    batchSize === null ||
    pollMs === null ||
    optOutExpiryDays === null
  ) {
    return { ok: false, reason: "invalid_worker_configuration" };
  }
  return {
    ok: true,
    config: {
      connectionString,
      recipientHashSecret,
      leaseSeconds,
      batchSize,
      pollMs,
      optOutExpiryDays,
      publicWebOrigin: normalizeOrigin(
        env.BOMI_PUBLIC_WEB_URL ?? env.BOMI_PUBLIC_APP_URL,
      ),
    },
  };
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code?: unknown }).code ?? "unknown");
  }
  return "unknown";
}

export class NotificationWorker {
  private readonly client: NotificationWorkerQueryClient;
  private readonly secret: string;
  private readonly adapters: NotificationAdapters;
  private readonly leaseSeconds: number;
  private readonly batchSize: number;
  private readonly optOutExpiryDays: number;
  private readonly publicWebOrigin: string;
  private readonly tokenGenerator: () => string;
  private readonly now: () => Date;

  constructor(options: NotificationWorkerOptions) {
    const leaseSeconds = options.leaseSeconds ?? 120;
    const batchSize = options.batchSize ?? 20;
    const optOutExpiryDays = options.optOutExpiryDays ?? 30;
    if (!Number.isInteger(leaseSeconds) || leaseSeconds < 60 || leaseSeconds > 900) {
      throw new Error("leaseSeconds must be between 60 and 900");
    }
    if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
      throw new Error("batchSize must be between 1 and 100");
    }
    if (!Number.isInteger(optOutExpiryDays) || optOutExpiryDays < 1 || optOutExpiryDays > 90) {
      throw new Error("optOutExpiryDays must be between 1 and 90");
    }
    if (!options.recipientHashSecret.trim()) {
      throw new Error("recipientHashSecret is required");
    }
    this.client = options.client;
    this.secret = options.recipientHashSecret;
    this.adapters = options.adapters;
    this.leaseSeconds = leaseSeconds;
    this.batchSize = batchSize;
    this.optOutExpiryDays = optOutExpiryDays;
    this.publicWebOrigin = normalizeOrigin(options.publicWebOrigin);
    this.tokenGenerator = options.tokenGenerator ?? generateOptOutToken;
    this.now = options.now ?? (() => new Date());
  }

  private async transaction<T>(work: () => Promise<T>): Promise<T> {
    await this.client.query("BEGIN");
    try {
      // The worker login is NOINHERIT; each transaction assumes only the
      // function-only worker caller role, which resets automatically at COMMIT/ROLLBACK.
      await this.client.query("SET LOCAL ROLE bomi_notification_worker");
      const result = await work();
      await this.client.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await this.client.query("ROLLBACK");
      } catch {
        // Connection may already be aborted.
      }
      throw error;
    }
  }

  async runOnce(): Promise<NotificationWorkerRunSummary> {
    if (!(await assertNotificationWorkerConnectionRole(this.client))) {
      throw new Error("notification_worker_role_not_permitted");
    }
    const summary: NotificationWorkerRunSummary = {
      reaped: 0,
      claimed: 0,
      sent: 0,
      retryScheduled: 0,
      failed: 0,
      deadLetter: 0,
      suppressed: 0,
      skipped: 0,
      stale: 0,
    };

    try {
      const reaped = await this.transaction(async () => {
        const result = await this.client.query<{ count: number | string }>(
          "SELECT bomi.notification_reap_expired($1::integer) AS count",
          [this.batchSize],
        );
        return Number(result.rows[0]?.count ?? 0);
      });
      summary.reaped = Number.isFinite(reaped) ? reaped : 0;
    } catch (error) {
      structuredLog("error", "worker.notification_reap_failed", {
        code: errorCode(error),
      });
    }

    let claims: ClaimedNotification[] = [];
    try {
      claims = await this.transaction(async () => {
        const result = await this.client.query<ClaimedNotification>(
          "SELECT * FROM bomi.notification_claim_due($1::integer, $2::integer)",
          [this.batchSize, this.leaseSeconds],
        );
        return result.rows;
      });
    } catch (error) {
      structuredLog("error", "worker.notification_claim_failed", {
        code: errorCode(error),
      });
      return summary;
    }
    summary.claimed = claims.length;
    const claimStartedAt = Date.now();
    for (const claim of claims) {
      try {
        const outcome = await this.processClaim(claim, claimStartedAt);
        switch (outcome) {
          case "sent":
            summary.sent += 1;
            break;
          case "retry_scheduled":
            summary.retryScheduled += 1;
            break;
          case "failed":
            summary.failed += 1;
            break;
          case "dead_letter":
            summary.deadLetter += 1;
            break;
          case "suppressed":
            summary.suppressed += 1;
            break;
          case "stale":
            summary.stale += 1;
            break;
          default:
            summary.skipped += 1;
            break;
        }
      } catch (error) {
        summary.skipped += 1;
        structuredLog("error", "worker.notification_claim_processing_failed", {
          notification_id: claim.notification_id,
          code: errorCode(error),
        });
      }
    }
    return summary;
  }

  private async processClaim(
    claim: ClaimedNotification,
    claimStartedAt: number,
  ): Promise<string> {
    const notificationId = claim.notification_id;
    const leaseToken = claim.lease_token;

    let context: NotificationContextRow;
    try {
      context = await this.transaction(async () => {
        const result = await this.client.query<NotificationContextRow>(
          "SELECT * FROM bomi.notification_get_context($1::uuid, $2::uuid)",
          [notificationId, leaseToken],
        );
        const row = result.rows[0];
        if (!row) throw new Error("notification_context_missing");
        return row;
      });
    } catch (error) {
      structuredLog("warn", "worker.notification_context_unavailable", {
        notification_id: notificationId,
        code: errorCode(error),
      });
      return "stale";
    }

    if (
      !context.recipient_address ||
      context.recipient_address.trim().length === 0 ||
      context.channel !== "email" &&
        context.channel !== "sms"
    ) {
      await this.recordResult(notificationId, leaseToken, {
        outcome: "mock_permanent_failure",
        providerMessageId: null,
        errorCode: "recipient_unavailable",
        retryAfterSeconds: null,
      });
      return "failed";
    }

    const recipientHash = keyedRecipientHash(
      context.channel,
      context.recipient_address,
      this.secret,
    );

    let authorization: { allowed: boolean; reason_code: string | null };
    try {
      authorization = await this.transaction(async () => {
        const result = await this.client.query<{ allowed: boolean; reason_code: string | null }>(
          "SELECT * FROM bomi.notification_authorize_send($1::uuid, $2::uuid, $3::text)",
          [notificationId, leaseToken, recipientHash],
        );
        const row = result.rows[0];
        if (!row) throw new Error("notification_authorization_missing");
        return row;
      });
    } catch (error) {
      const code = errorCode(error);
      if (isLeaseInvalid(error)) {
        return "stale";
      }
      structuredLog("error", "worker.notification_authorize_failed", {
        notification_id: notificationId,
        code,
      });
      return "skipped";
    }
    if (!authorization.allowed) {
      structuredLog("info", "worker.notification_suppressed", {
        notification_id: notificationId,
        reason_code: authorization.reason_code ?? "suppressed",
      });
      return "suppressed";
    }

    const token = this.tokenGenerator();
    const tokenHash = hashOptOutToken(token);
    const slug = encodeURIComponent(context.storefront_slug);
    const reference = encodeURIComponent(context.order_public_reference);
    const trackingUrl = `${this.publicWebOrigin}/store/${slug}?view=tracking&reference=${reference}`;
    const optOutUrl = `${this.publicWebOrigin}/store/${slug}/notifications/opt-out?token=${encodeURIComponent(token)}`;

    let rendered: { subject: string; body: string };
    try {
      const support =
        typeof context.support_contact === "object" && context.support_contact !== null
          ? (context.support_contact as Record<string, unknown>)
          : null;
      const variables = buildTemplateVariables({
        storefrontName: context.storefront_display_name,
        orderReference: context.order_public_reference,
        eventCode: context.event_code as Parameters<typeof buildTemplateVariables>[0]["eventCode"],
        trackingUrl,
        optOutUrl,
        supportContact: support
          ? {
              email: typeof support.email === "string" ? support.email : null,
              phone: typeof support.phone === "string" ? support.phone : null,
            }
          : null,
        templateCode: context.template_code,
        templateVersion: context.template_version || NOTIFICATION_TEMPLATE_VERSION,
      });
      rendered = renderNotificationTemplate({
        templateCode: context.template_code,
        eventCode: context.event_code as Parameters<typeof buildTemplateVariables>[0]["eventCode"],
        variables,
      });
    } catch {
      await this.recordResult(notificationId, leaseToken, {
        outcome: "mock_permanent_failure",
        providerMessageId: null,
        errorCode: "template_render_failed",
        retryAfterSeconds: null,
      });
      return "failed";
    }

    const expiresAt = new Date(this.now().getTime() + this.optOutExpiryDays * 86_400_000);
    try {
      await this.transaction(async () => {
        await this.client.query(
          "SELECT bomi.notification_register_opt_out_token($1::uuid, $2::uuid, $3::text, $4::timestamptz)",
          [notificationId, leaseToken, tokenHash, expiresAt.toISOString()],
        );
      });
    } catch (error) {
      if (isLeaseInvalid(error)) return "stale";
      structuredLog("error", "worker.notification_opt_out_token_failed", {
        notification_id: notificationId,
        code: errorCode(error),
      });
      return "skipped";
    }

    // Do not start an external/mock send when the bounded lease may lapse.
    if (Date.now() - claimStartedAt + 1_000 > this.leaseSeconds * 1_000) {
      structuredLog("warn", "worker.notification_lease_insufficient_for_send", {
        notification_id: notificationId,
      });
      return "skipped";
    }

    const adapter = context.channel === "email" ? this.adapters.email : this.adapters.sms;
    let sendResult: NotificationSendResult;
    try {
      sendResult = await adapter.send(
        {
          notificationId,
          idempotencyKey: notificationId,
          channel: context.channel,
          recipient: context.recipient_address,
          recipientMasked: context.recipient_masked,
          subject: rendered.subject,
          body: rendered.body,
          templateCode: context.template_code,
          templateVersion: context.template_version || NOTIFICATION_TEMPLATE_VERSION,
        },
        Number(claim.attempt_no),
      );
    } catch {
      sendResult = {
        outcome: "mock_outcome_unknown",
        providerMessageId: null,
        errorCode: "adapter_outcome_unknown",
        retryAfterSeconds: null,
      };
    }

    return this.recordResult(notificationId, leaseToken, sendResult);
  }

  private async recordResult(
    notificationId: string,
    leaseToken: string,
    result: NotificationSendResult,
  ): Promise<string> {
    try {
      const row = await this.transaction(async () => {
        const response = await this.client.query<{
          status: string;
          attempt_no: number | string;
          next_attempt_at: unknown;
        }>(
          `SELECT * FROM bomi.notification_record_result(
             $1::uuid, $2::uuid, $3::text, $4::text, $5::text, $6::integer
           )`,
          [
            notificationId,
            leaseToken,
            result.outcome,
            result.providerMessageId,
            result.errorCode,
            result.retryAfterSeconds,
          ],
        );
        return response.rows[0];
      });
      if (!row) return "skipped";
      structuredLog("info", "worker.notification_result_recorded", {
        notification_id: notificationId,
        status: row.status,
      });
      return row.status;
    } catch (error) {
      if (isLeaseInvalid(error)) {
        structuredLog("warn", "worker.notification_result_stale_lease", {
          notification_id: notificationId,
        });
        return "stale";
      }
      structuredLog("error", "worker.notification_result_failed", {
        notification_id: notificationId,
        code: errorCode(error),
      });
      return "skipped";
    }
  }
}

function isLeaseInvalid(error: unknown): boolean {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code ?? "")
      : "";
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String((error as { message?: unknown }).message ?? "")
      : "";
  return code === "P0002" || message === "notification_lease_invalid";
}

export async function assertNotificationWorkerConnectionRole(
  client: NotificationWorkerQueryClient,
): Promise<boolean> {
  const result = await client.query<{
    rolcanlogin: boolean;
    rolsuper: boolean;
    rolcreatedb: boolean;
    rolcreaterole: boolean;
    rolinherit: boolean;
    rolbypassrls: boolean;
    rolreplication: boolean;
    worker_member: boolean;
    only_worker_member: boolean;
  }>(
    `SELECT r.rolcanlogin,
            r.rolsuper,
            r.rolcreatedb,
            r.rolcreaterole,
            r.rolinherit,
            r.rolbypassrls,
            r.rolreplication,
            EXISTS (
              SELECT 1
                FROM pg_catalog.pg_auth_members AS membership
                JOIN pg_catalog.pg_roles AS worker ON worker.oid = membership.roleid
               WHERE membership.member = r.oid
                 AND worker.rolname = 'bomi_notification_worker'
            ) AS worker_member,
            NOT EXISTS (
              SELECT 1
                FROM pg_catalog.pg_auth_members AS membership
                JOIN pg_catalog.pg_roles AS granted ON granted.oid = membership.roleid
               WHERE membership.member = r.oid
                 AND granted.rolname <> 'bomi_notification_worker'
            ) AS only_worker_member
       FROM pg_catalog.pg_roles AS r
      WHERE r.rolname = session_user`,
  );
  const role = result.rows[0];
  return Boolean(
    role &&
      role.rolcanlogin === true &&
      role.rolsuper === false &&
      role.rolcreatedb === false &&
      role.rolcreaterole === false &&
      role.rolinherit === false &&
      role.rolbypassrls === false &&
      role.rolreplication === false &&
      role.worker_member === true &&
      role.only_worker_member === true,
  );
}
