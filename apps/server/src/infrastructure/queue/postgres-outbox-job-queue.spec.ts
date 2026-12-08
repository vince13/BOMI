/**
 * Integration test — runs when TEST_DATABASE_URL is set (disposable Postgres).
 */
import { Client } from "pg";
import { PostgresOutboxJobQueue } from "./postgres-outbox-job-queue";
import { OutboxJobWorker } from "../workers/outbox-job-worker";

const tenant = "11111111-1111-4111-8111-111111111111";
const tenantB = "22222222-2222-4222-8222-222222222222";
const url = process.env.TEST_DATABASE_URL?.trim();

(url ? describe : describe.skip)("PostgresOutboxJobQueue (disposable DB)", () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ connectionString: url });
    await client.connect();
    await client.query(PostgresOutboxJobQueue.DDL);
  });

  afterAll(async () => {
    await client.query("DROP TABLE IF EXISTS bomi_job_outbox");
    await client.end();
  });

  it("enqueues, polls, and acknowledges", async () => {
    const queue = new PostgresOutboxJobQueue(client);
    const job = await queue.enqueue({ tenantId: tenant, kind: "probe", payload: { a: 1 } });
    const polled = await queue.pollNext();
    expect(polled?.id).toBe(job.id);
    expect(polled?.tenantId).toBe(tenant);
    await queue.acknowledge(job.id);
    expect(await queue.pollNext()).toBeNull();
  });

  it("scopes jobs by tenant id on envelope", async () => {
    const queue = new PostgresOutboxJobQueue(client);
    await queue.enqueue({ tenantId: tenant, kind: "probe-a", payload: {} });
    await queue.enqueue({ tenantId: tenantB, kind: "probe-b", payload: {} });
    const first = await queue.pollNext();
    expect(first?.tenantId).toBe(tenant);
    await queue.acknowledge(first!.id);
    const second = await queue.pollNext();
    expect(second?.tenantId).toBe(tenantB);
    await queue.acknowledge(second!.id);
  });

  it("releases with backoff and polls again", async () => {
    const queue = new PostgresOutboxJobQueue(client);
    const job = await queue.enqueue({ tenantId: tenant, kind: "probe", payload: {} });
    const polled = await queue.pollNext();
    expect(polled?.id).toBe(job.id);
    await queue.releaseWithBackoff(polled!, "transient", 0);
    await client.query(`UPDATE bomi_job_outbox SET visible_at = now() WHERE id = $1::uuid`, [job.id]);
    const again = await queue.pollNext();
    expect(again?.id).toBe(job.id);
    await queue.acknowledge(job.id);
  });

  it("records dead letter and stops polling released jobs", async () => {
    const queue = new PostgresOutboxJobQueue(client);
    const job = await queue.enqueue({ tenantId: tenant, kind: "probe", payload: {} });
    const polled = await queue.pollNext();
    await queue.recordDeadLetter(polled!, "permanent");
    expect(await queue.pollNext()).toBeNull();
  });

  it("worker retries failures and dead-letters unknown kinds", async () => {
    const queue = new PostgresOutboxJobQueue(client);
    const worker = new OutboxJobWorker(queue, {
      "fail.once": async (job) => {
        if (job.attempt < 2) throw new Error("boom");
      },
    });
    await queue.enqueue({ tenantId: tenant, kind: "fail.once", payload: {} });
    expect(await worker.processOne()).toBe("retry");
    await client.query(`UPDATE bomi_job_outbox SET visible_at = now()`);
    expect(await worker.processOne()).toBe("ok");
    expect(await queue.pollNext()).toBeNull();

    await queue.enqueue({ tenantId: tenant, kind: "missing.handler", payload: {} });
    expect(await worker.processOne()).toBe("dead");
    expect(await queue.pollNext()).toBeNull();
  });
});