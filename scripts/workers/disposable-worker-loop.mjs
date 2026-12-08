#!/usr/bin/env node
/**
 * Local worker loop sketch: polls JOB_URL or prints guidance for pgmq worker (ADR-008).
 * Does not connect to hosted Supabase without DATABASE_URL.
 */
const endpoint = process.env.BOMI_WORKER_POLL_URL?.trim();
if (!endpoint) {
  console.log(
    JSON.stringify({
      event: "worker.not_configured",
      hint: "Set BOMI_WORKER_POLL_URL when Nest worker HTTP poll endpoint exists; use InMemoryJobQueue in unit tests meanwhile.",
    }),
  );
  process.exit(0);
}

const intervalMs = Number(process.env.BOMI_WORKER_INTERVAL_MS ?? "5000");
console.log(JSON.stringify({ event: "worker.loop_start", endpoint, intervalMs }));

const timer = setInterval(async () => {
  try {
    const response = await fetch(endpoint, { method: "POST" });
    const body = await response.text();
    console.log(JSON.stringify({ event: "worker.poll", status: response.status, body: body.slice(0, 200) }));
  } catch (error) {
    console.error(JSON.stringify({ event: "worker.poll_error", message: String(error) }));
  }
}, intervalMs);

process.on("SIGTERM", () => {
  clearInterval(timer);
  process.exit(0);
});