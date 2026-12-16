import type { CommerceNotificationChannel } from "@bomi/contracts";

export type MockNotificationOutcome =
  | "mock_accepted"
  | "mock_transient_failure"
  | "mock_permanent_failure"
  | "mock_outcome_unknown";

export interface NotificationSendInput {
  notificationId: string;
  /** Stable opaque notification id used as provider idempotency key on every retry. */
  idempotencyKey: string;
  channel: CommerceNotificationChannel;
  recipient: string;
  recipientMasked: string;
  subject: string;
  body: string;
  templateCode: string;
  templateVersion: string;
}

export interface NotificationSendResult {
  outcome: MockNotificationOutcome;
  providerMessageId: string | null;
  errorCode: string | null;
  retryAfterSeconds: number | null;
}

export interface CapturedNotificationMessage {
  notificationId: string;
  idempotencyKey: string;
  channel: CommerceNotificationChannel;
  recipient: string;
  recipientMasked: string;
  subject: string;
  body: string;
  templateCode: string;
  templateVersion: string;
  outcome: MockNotificationOutcome;
}

export type MockOutcomeResolver = (
  input: NotificationSendInput,
  attempt: number,
) => MockNotificationOutcome | undefined;

export interface NotificationAdapter {
  readonly channel: CommerceNotificationChannel;
  send(input: NotificationSendInput, attempt: number): Promise<NotificationSendResult>;
}

/**
 * In-memory mock adapter. It performs no network or provider I/O, labels every outcome
 * as mock, honours the caller's stable idempotency key, and captures rendered messages
 * only in process memory for local/disposable tests.
 */
export class MockNotificationAdapter implements NotificationAdapter {
  readonly captured: CapturedNotificationMessage[] = [];
  private readonly seenIdempotencyKeys = new Set<string>();

  constructor(
    readonly channel: CommerceNotificationChannel,
    private readonly options: {
      capture?: boolean;
      resolveOutcome?: MockOutcomeResolver;
    } = {},
  ) {}

  async send(input: NotificationSendInput, attempt: number): Promise<NotificationSendResult> {
    if (input.channel !== this.channel) {
      throw new Error("Mock adapter channel mismatch.");
    }
    const outcome = this.options.resolveOutcome?.(input, attempt) ?? "mock_accepted";
    if (this.options.capture) {
      this.captured.push({
        notificationId: input.notificationId,
        idempotencyKey: input.idempotencyKey,
        channel: input.channel,
        recipient: input.recipient,
        recipientMasked: input.recipientMasked,
        subject: input.subject,
        body: input.body,
        templateCode: input.templateCode,
        templateVersion: input.templateVersion,
        outcome,
      });
    }
    const providerMessageId =
      outcome === "mock_accepted" || outcome === "mock_outcome_unknown"
        ? `mock-${this.channel}-${input.notificationId.replace(/-/g, "").slice(0, 12)}`
        : null;
    let errorCode: string | null = null;
    if (outcome === "mock_transient_failure") errorCode = "mock_transient_failure";
    if (outcome === "mock_permanent_failure") errorCode = "mock_permanent_failure";
    if (outcome === "mock_outcome_unknown") errorCode = "mock_outcome_unknown";
    const duplicate = this.seenIdempotencyKeys.has(input.idempotencyKey);
    if (outcome === "mock_accepted") this.seenIdempotencyKeys.add(input.idempotencyKey);
    return {
      outcome,
      providerMessageId,
      errorCode,
      retryAfterSeconds: outcome === "mock_transient_failure" && duplicate ? 30 : null,
    };
  }
}

export interface NotificationAdapters {
  email: NotificationAdapter;
  sms: NotificationAdapter;
}

export function createMockNotificationAdapters(options: {
  capture?: boolean;
  resolveEmailOutcome?: MockOutcomeResolver;
  resolveSmsOutcome?: MockOutcomeResolver;
} = {}): NotificationAdapters & {
  email: MockNotificationAdapter;
  sms: MockNotificationAdapter;
} {
  return {
    email: new MockNotificationAdapter("email", {
      capture: options.capture,
      resolveOutcome: options.resolveEmailOutcome,
    }),
    sms: new MockNotificationAdapter("sms", {
      capture: options.capture,
      resolveOutcome: options.resolveSmsOutcome,
    }),
  };
}
