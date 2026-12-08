import { InMemoryJobQueue } from "./in-memory-job-queue";

const tenant = "11111111-1111-4111-8111-111111111111";

describe("InMemoryJobQueue", () => {
  it("enqueues and polls FIFO with tenant isolation on envelope", async () => {
    const queue = new InMemoryJobQueue();
    const first = await queue.enqueue({
      tenantId: tenant,
      kind: "evidence.confirm",
      payload: { objectKey: `${tenant}/a.pdf` },
    });
    const second = await queue.enqueue({
      tenantId: tenant,
      kind: "notify.email",
      payload: { to: "ops@example.com" },
    });
    expect(await queue.pollNext()).toEqual(first);
    expect(await queue.pollNext()).toEqual(second);
    expect(await queue.pollNext()).toBeNull();
  });

  it("refuses enqueue without a tenant UUID", async () => {
    const queue = new InMemoryJobQueue();
    await expect(
      queue.enqueue({ tenantId: "not-uuid", kind: "test", payload: {} }),
    ).rejects.toThrow(/tenantId/);
  });

  it("records dead letters for operator review", async () => {
    const queue = new InMemoryJobQueue();
    const job = await queue.enqueue({ tenantId: tenant, kind: "test", payload: {} });
    await queue.recordDeadLetter(job, "max retries");
    expect(queue.deadLetters).toHaveLength(1);
    expect(queue.deadLetters[0]?.reason).toBe("max retries");
  });
});