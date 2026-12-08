/**
 * Integration test — runs when TEST_DATABASE_URL is set (disposable Postgres).
 */
import { Client } from "pg";
import { PostgresOutboxJobQueue } from "./postgres-outbox-job-queue";

const tenant = "11111111-1111-4111-8111-111111111111";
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
    await queue.acknowledge(job.id);
    expect(await queue.pollNext()).toBeNull();
  });
});