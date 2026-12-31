/**
 * Tranche 3.1 — OutboxJobWorker executes handlers through operating-context runner.
 */
import { Client } from "pg";
import { PostgresOutboxJobQueue } from "../src/infrastructure/queue/postgres-outbox-job-queue";
import { OutboxJobWorker } from "../src/infrastructure/workers/outbox-job-worker";
import {
  runJobWithWorkerOperatingContext,
  WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID,
  WORKER_PAYLOAD_OPERATING_BUSINESS_ID,
} from "../src/infrastructure/workers/worker-operating-context";
import type { SessionQueryClient } from "../src/infrastructure/database/authorised-session";
import {
  assertWorkerActorMayOperateBusiness,
  seedOutboxWorkerOperatingFixtures,
  WORKER_FIXTURE_BUSINESS_A as businessA,
  WORKER_FIXTURE_BUSINESS_B as businessB,
  WORKER_FIXTURE_ITEM_A as itemA,
  WORKER_FIXTURE_ITEM_B as itemB,
  WORKER_FIXTURE_TENANT as tenant,
  WORKER_FIXTURE_USER as user,
} from "./multi-business-outbox-worker-fixtures";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

describeDb("OutboxJobWorker operating context (Tranche 3.1)", () => {
  let admin: Client;

  beforeEach(async () => {
    await admin.query("DELETE FROM bomi_job_outbox");
  });

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seedOutboxWorkerOperatingFixtures(admin);
    await assertWorkerActorMayOperateBusiness(admin, businessA);
    await assertWorkerActorMayOperateBusiness(admin, businessB);
    await admin.query(PostgresOutboxJobQueue.DDL);
    await admin.query("GRANT ALL ON TABLE bomi_job_outbox TO bomi_app");
  });

  afterAll(async () => {
    await admin?.end().catch(() => undefined);
  });

  it("runs business-scoped handler via worker context runner", async () => {
    const queue = new PostgresOutboxJobQueue(admin);
    let seenBusiness = "";
    const worker = new OutboxJobWorker(
      queue,
      {
        "test.scope_probe": async () => {
          const g = await admin.query<{ v: string | null }>(
            `SELECT NULLIF(current_setting('bomi.operating_business_id', true), '') AS v`,
          );
          seenBusiness = g.rows[0]?.v ?? "";
        },
      },
      async (job, run) =>
        runJobWithWorkerOperatingContext(admin as unknown as SessionQueryClient, job, run),
    );
    await queue.enqueue({
      tenantId: tenant,
      kind: "test.scope_probe",
      payload: {
        [WORKER_PAYLOAD_OPERATING_BUSINESS_ID]: businessA,
        [WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID]: user,
      },
    });
    await admin.query("BEGIN");
    await admin.query("SET LOCAL ROLE bomi_app");
    try {
      expect(await worker.processOne()).toBe("ok");
    } finally {
      await admin.query("ROLLBACK");
    }
    expect(seenBusiness).toBe(businessA);
  });

  it("isolates sequential jobs on one connection", async () => {
    const queue = new PostgresOutboxJobQueue(admin);
    const seen: string[] = [];
    const worker = new OutboxJobWorker(
      queue,
      {
        "test.scope_seq": async () => {
          const g = await admin.query<{ v: string | null }>(
            `SELECT NULLIF(current_setting('bomi.operating_business_id', true), '') AS v`,
          );
          seen.push(g.rows[0]?.v ?? "");
          const items = await admin.query<{ id: string }>(
            `SELECT id FROM inventory_items
              WHERE tenant_id = bomi.current_tenant_id()
                AND bomi.scope_within_operating_business(scope_type, scope_id)`,
          );
          seen.push(items.rows.map((r) => r.id).sort().join(","));
        },
      },
      async (job, run) =>
        runJobWithWorkerOperatingContext(admin as unknown as SessionQueryClient, job, run),
    );
    for (const businessId of [businessA, businessB]) {
      await queue.enqueue({
        tenantId: tenant,
        kind: "test.scope_seq",
        payload: {
          [WORKER_PAYLOAD_OPERATING_BUSINESS_ID]: businessId,
          [WORKER_PAYLOAD_ACTOR_USER_ACCOUNT_ID]: user,
        },
      });
    }
    await admin.query("BEGIN");
    await admin.query("SET LOCAL ROLE bomi_app");
    try {
      expect(await worker.processOne()).toBe("ok");
      expect(await worker.processOne()).toBe("ok");
    } finally {
      await admin.query("ROLLBACK");
    }
    expect(seen[0]).toBe(businessA);
    expect(seen[2]).toBe(businessB);
    expect(seen[1]).toContain(itemA);
    expect(seen[1]).not.toContain(itemB);
    expect(seen[3]).toContain(itemB);
    expect(seen[3]).not.toContain(itemA);
  });
});