import { createMockNotificationAdapters } from "./notification-adapters";
import {
  generateOptOutToken,
  hashOptOutToken,
  keyedRecipientHash,
  maskRecipient,
  safeHexEqual,
} from "./notification-crypto";
import {
  NotificationWorker,
  assertNotificationWorkerConnectionRole,
  resolveNotificationWorkerConfig,
  type NotificationWorkerQueryClient,
} from "./notification-worker";
import {
  builtInTemplateCatalogue,
  renderNotificationTemplate,
  renderTemplateText,
} from "./notification-templates";

type Handler = (
  sql: string,
  params: readonly unknown[],
) => { rows: Record<string, unknown>[] } | Promise<{ rows: Record<string, unknown>[] }>;

function fakeClient(handler: Handler): NotificationWorkerQueryClient & {
  queries: { sql: string; params: readonly unknown[] }[];
} {
  const queries: { sql: string; params: readonly unknown[] }[] = [];
  return {
    queries,
    async query<Row extends Record<string, unknown>>(sql: string, params: readonly unknown[] = []) {
      queries.push({ sql, params });
      return (await handler(sql, params)) as { rows: Row[] };
    },
  };
}

const ROLE_ROW = {
  rolcanlogin: true,
  rolsuper: false,
  rolcreatedb: false,
  rolcreaterole: false,
  rolinherit: false,
  rolbypassrls: false,
  rolreplication: false,
  worker_member: true,
  only_worker_member: true,
};

const NOTIFICATION_ID = "d1000000-0000-4000-8000-000000000001";
const LEASE_TOKEN = "d2000000-0000-4000-8000-000000000001";
const CONTEXT_ROW = {
  notification_id: NOTIFICATION_ID,
  event_code: "order_placed",
  channel: "email",
  template_code: "order_status_email_v1",
  template_version: "1",
  order_public_reference: "ORD-ABCDEF12",
  storefront_display_name: "Test Store",
  storefront_slug: "test-store",
  support_contact: { email: "support@example.invalid" },
  recipient_address: "customer@example.test",
  recipient_masked: "c***@example.test",
};

function workerHandler(overrides: Partial<Record<string, Handler>> = {}): Handler {
  return async (sql, params) => {
    const override = Object.entries(overrides).find(([needle]) => sql.includes(needle));
    if (override?.[1]) return override[1](sql, params);
    if (sql.includes("FROM pg_catalog.pg_roles AS r")) return { rows: [ROLE_ROW] };
    if (sql.includes("notification_reap_expired")) return { rows: [{ count: 0 }] };
    if (sql.includes("notification_claim_due")) {
      return {
        rows: [{ notification_id: NOTIFICATION_ID, lease_token: LEASE_TOKEN, attempt_no: 1 }],
      };
    }
    if (sql.includes("notification_get_context")) return { rows: [CONTEXT_ROW] };
    if (sql.includes("notification_authorize_send")) {
      return { rows: [{ allowed: true, reason_code: "allowed" }] };
    }
    if (sql.includes("notification_register_opt_out_token")) return { rows: [{ id: NOTIFICATION_ID }] };
    if (sql.includes("notification_record_result")) {
      return { rows: [{ status: "sent", attempt_no: 1, next_attempt_at: null }] };
    }
    if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
    if (sql.includes("SET LOCAL ROLE")) return { rows: [] };
    return { rows: [] };
  };
}

function worker(
  client: NotificationWorkerQueryClient,
  options: {
    resolveEmailOutcome?: NonNullable<
      Parameters<typeof createMockNotificationAdapters>[0]
    >["resolveEmailOutcome"];
  } = {},
) {
  return new NotificationWorker({
    client,
    recipientHashSecret: "unit-test-recipient-hash-secret",
    adapters: createMockNotificationAdapters({
      capture: true,
      resolveEmailOutcome: options.resolveEmailOutcome,
    }),
    tokenGenerator: () => "raw-opt-out-token",
    publicWebOrigin: "https://shop.example.test",
  });
}

describe("notification crypto", () => {
  it("generates a 256-bit URL-safe token and stores only its hash", () => {
    const token = generateOptOutToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashOptOutToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOptOutToken(token)).not.toContain(token);
    expect(hashOptOutToken(token)).toBe(hashOptOutToken(token));
  });

  it("binds keyed recipient hashes to channel and normalises recipient values", () => {
    const secret = "unit-test-secret";
    expect(keyedRecipientHash("email", " Customer@Example.TEST ", secret)).toBe(
      keyedRecipientHash("email", "customer@example.test", secret),
    );
    expect(keyedRecipientHash("email", "customer@example.test", secret)).not.toBe(
      keyedRecipientHash("sms", "customer@example.test", secret),
    );
    expect(keyedRecipientHash("sms", "+234 (801) 234-5678", secret)).toBe(
      keyedRecipientHash("sms", "2348012345678", secret),
    );
  });

  it("masks recipients without exposing the full value", () => {
    expect(maskRecipient("email", "customer@example.test")).toBe("c***@example.test");
    expect(maskRecipient("sms", "+234 801 234 5678")).toBe("***5678");
    expect(maskRecipient("email", "")).toBe("not provided");
  });

  it("compares equal-length hex values safely", () => {
    expect(safeHexEqual("a".repeat(64), "a".repeat(64))).toBe(true);
    expect(safeHexEqual("a".repeat(64), "b".repeat(64))).toBe(false);
    expect(safeHexEqual("short", "longer")).toBe(false);
  });
});

describe("notification templates", () => {
  it("exposes a read-only built-in catalogue for both channels and all events", () => {
    const catalogue = builtInTemplateCatalogue();
    expect(catalogue).toHaveLength(16);
    expect(catalogue.filter((entry) => entry.channel === "email")).toHaveLength(8);
    expect(catalogue.filter((entry) => entry.channel === "sms")).toHaveLength(8);
    expect(catalogue.every((entry) => entry.version === "1")).toBe(true);
    expect(catalogue.every((entry) => entry.preview.length > 0)).toBe(true);
    expect(catalogue.some((entry) => entry.sampleSubject.includes("—"))).toBe(true);
  });

  it("renders built-in variables and rejects unknown template variables", () => {
    const rendered = renderNotificationTemplate({
      templateCode: "order_status_email_v1",
      eventCode: "order_placed",
      variables: {
        storefront_name: "Test Store",
        order_reference: "ORD-ABCDEF12",
        event_headline: "Order received",
        event_message: "Your order was received.",
        tracking_url: "https://shop.example.test/track",
        opt_out_url: "https://shop.example.test/opt-out",
        support_line: "",
        template_code: "order_status_email_v1",
        template_version: "1",
      },
    });
    expect(rendered.subject).toContain("Order received");
    expect(rendered.body).toContain("ORD-ABCDEF12");
    expect(rendered.body).toContain("https://shop.example.test/opt-out");
    expect(() =>
      renderTemplateText("Hello {{not_allowed}}", { storefront_name: "Store" }),
    ).toThrow("Unknown notification template variables");
  });

  it("sanitises control characters and line breaks from values", () => {
    expect(
      renderTemplateText("Subject {{storefront_name}}", {
        storefront_name: "Store\r\nBcc: attacker@example.test",
      }),
    ).toBe("Subject Store Bcc: attacker@example.test");
  });
});

describe("mock notification adapters", () => {
  it("performs no network I/O and records only in-memory mock outcomes", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("network must not be used");
    });
    const adapters = createMockNotificationAdapters({ capture: true });
    const result = await adapters.email.send(
      {
        notificationId: NOTIFICATION_ID,
        idempotencyKey: NOTIFICATION_ID,
        channel: "email",
        recipient: "customer@example.test",
        recipientMasked: "c***@example.test",
        subject: "Subject",
        body: "Body",
        templateCode: "order_status_email_v1",
        templateVersion: "1",
      },
      1,
    );
    expect(result.outcome).toBe("mock_accepted");
    expect(result.providerMessageId).toMatch(/^mock-email-/);
    expect(adapters.email.captured).toHaveLength(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("notification worker configuration", () => {
  it("never falls back to ordinary application database credentials", () => {
    expect(
      resolveNotificationWorkerConfig({
        DATABASE_URL: "postgresql://app:secret@example.test/app",
        DATABASE_URL_APP: "postgresql://app:secret@example.test/app",
        NOTIFICATION_RECIPIENT_HASH_SECRET: "secret",
      }),
    ).toEqual({ ok: false, reason: "worker_database_not_configured" });
    expect(
      resolveNotificationWorkerConfig({
        DATABASE_URL_NOTIFICATION_WORKER: "postgresql://worker:secret@example.test/app",
        DATABASE_URL: "postgresql://app:secret@example.test/app",
      }),
    ).toEqual({ ok: false, reason: "recipient_hash_secret_not_configured" });
  });

  it("accepts only the dedicated URL and bounded configuration", () => {
    const resolved = resolveNotificationWorkerConfig({
      DATABASE_URL_NOTIFICATION_WORKER: "postgresql://worker:secret@example.test/app",
      NOTIFICATION_RECIPIENT_HASH_SECRET: "secret",
      NOTIFICATION_WORKER_LEASE_SECONDS: "120",
      NOTIFICATION_WORKER_BATCH_SIZE: "20",
      NOTIFICATION_WORKER_POLL_MS: "5000",
      NOTIFICATION_OPT_OUT_EXPIRY_DAYS: "30",
      BOMI_PUBLIC_WEB_URL: "https://shop.example.test/path",
    });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.config.connectionString).toBe(
        "postgresql://worker:secret@example.test/app",
      );
      expect(resolved.config.publicWebOrigin).toBe("https://shop.example.test");
    }
    expect(
      resolveNotificationWorkerConfig({
        DATABASE_URL_NOTIFICATION_WORKER: "postgresql://worker:secret@example.test/app",
        NOTIFICATION_RECIPIENT_HASH_SECRET: "secret",
        NOTIFICATION_WORKER_LEASE_SECONDS: "59",
      }),
    ).toEqual({ ok: false, reason: "invalid_worker_configuration" });
  });
});

describe("notification worker role assertion and lifecycle", () => {
  it("requires the exact owner-created login role and only worker membership", async () => {
    const good = fakeClient(workerHandler());
    await expect(assertNotificationWorkerConnectionRole(good)).resolves.toBe(true);
    for (const patch of [
      { rolsuper: true },
      { rolinherit: true },
      { rolbypassrls: true },
      { worker_member: false },
      { only_worker_member: false },
    ]) {
      const client = fakeClient(async () => ({ rows: [{ ...ROLE_ROW, ...patch }] }));
      await expect(assertNotificationWorkerConnectionRole(client)).resolves.toBe(false);
    }
  });

  it("claims, renders, authorises and records a mock send without tenant/user GUCs", async () => {
    const client = fakeClient(workerHandler());
    const adapters = createMockNotificationAdapters({ capture: true });
    const instance = new NotificationWorker({
      client,
      recipientHashSecret: "unit-test-recipient-hash-secret",
      adapters,
      tokenGenerator: () => "raw-opt-out-token",
      publicWebOrigin: "https://shop.example.test",
    });
    const summary = await instance.runOnce();
    expect(summary).toMatchObject({ claimed: 1, sent: 1, skipped: 0, stale: 0 });
    expect(adapters.email.captured).toHaveLength(1);
    expect(adapters.email.captured[0]?.body).toContain(
      "https://shop.example.test/store/test-store?view=tracking&reference=ORD-ABCDEF12",
    );
    expect(adapters.email.captured[0]?.body).toContain("raw-opt-out-token");
    const register = client.queries.find((entry) =>
      entry.sql.includes("notification_register_opt_out_token"),
    );
    expect(register?.params[2]).toBe(hashOptOutToken("raw-opt-out-token"));
    expect(register?.params[2]).not.toBe("raw-opt-out-token");
    const roleQueries = client.queries.filter((entry) =>
      entry.sql.includes("SET LOCAL ROLE bomi_notification_worker"),
    );
    expect(roleQueries.length).toBeGreaterThanOrEqual(5);
    expect(
      client.queries.every(
        (entry) => !entry.sql.includes("bomi.tenant_id") && !entry.sql.includes("bomi.user_account_id"),
      ),
    ).toBe(true);
  });

  it("does not send when authorization reports suppression", async () => {
    const client = fakeClient(
      workerHandler({
        notification_authorize_send: async () => ({
          rows: [{ allowed: false, reason_code: "provider_suppression" }],
        }),
      }),
    );
    const adapters = createMockNotificationAdapters({ capture: true });
    const summary = await new NotificationWorker({
      client,
      recipientHashSecret: "unit-test-recipient-hash-secret",
      adapters,
      tokenGenerator: () => "raw-opt-out-token",
    }).runOnce();
    expect(summary).toMatchObject({ claimed: 1, suppressed: 1, sent: 0 });
    expect(adapters.email.captured).toHaveLength(0);
    expect(
      client.queries.some((entry) => entry.sql.includes("notification_register_opt_out_token")),
    ).toBe(false);
  });

  it("treats a lost lease as stale and does not send", async () => {
    const leaseError = Object.assign(new Error("notification_lease_invalid"), { code: "P0002" });
    const client = fakeClient(
      workerHandler({
        notification_get_context: async () => {
          throw leaseError;
        },
      }),
    );
    const adapters = createMockNotificationAdapters({ capture: true });
    const summary = await new NotificationWorker({
      client,
      recipientHashSecret: "unit-test-recipient-hash-secret",
      adapters,
      tokenGenerator: () => "raw-opt-out-token",
    }).runOnce();
    expect(summary).toMatchObject({ claimed: 1, stale: 1, sent: 0 });
    expect(adapters.email.captured).toHaveLength(0);
  });

  it("maps transient and permanent mock outcomes to their returned lifecycle states", async () => {
    for (const [status, expected] of [
      ["retry_scheduled", "retryScheduled"],
      ["failed", "failed"],
      ["dead_letter", "deadLetter"],
    ] as const) {
      const client = fakeClient(
        workerHandler({
          notification_record_result: async () => ({
            rows: [{ status, attempt_no: 1, next_attempt_at: null }],
          }),
        }),
      );
      const adapters = createMockNotificationAdapters({
        capture: true,
        resolveEmailOutcome: () => "mock_transient_failure",
      });
      const summary = await new NotificationWorker({
        client,
        recipientHashSecret: "unit-test-recipient-hash-secret",
        adapters,
        tokenGenerator: () => "raw-opt-out-token",
      }).runOnce();
      expect(summary[expected]).toBe(1);
    }
  });
});
