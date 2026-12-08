import { InMemoryJobQueue } from "../queue/in-memory-job-queue";
import { OutboxJobWorker } from "./outbox-job-worker";

const tenant = "11111111-1111-4111-8111-111111111111";

describe("OutboxJobWorker", () => {
  it("processes a job and removes it when queue supports acknowledge", async () => {
    const queue = new InMemoryJobQueue();
    const worker = new OutboxJobWorker(queue, {
      "test.echo": async () => undefined,
    });
    await queue.enqueue({ tenantId: tenant, kind: "test.echo", payload: {} });
    expect(await worker.processOne()).toBe("ok");
    expect(await queue.pollNext()).toBeNull();
  });
});