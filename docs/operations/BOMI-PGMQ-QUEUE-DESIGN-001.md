# BOMI — Persistent Queue Design (pgmq) 001

**Date:** 8 December 2026.  
**ADR:** ADR-008.  
**Test double:** `InMemoryJobQueue` — **development/test only**, not production.

---

## Production target

| Piece | Responsibility |
| ----- | -------------- |
| `pgmq` extension | Durable queue on staging Postgres |
| `PgMqJobQueue` (future) | Implements `JobQueuePort` enqueue/poll/ack |
| Worker service | Separate process (Fly/Render worker per ADR-002) |
| `failed_jobs` table | Terminal failures + reason for ops review |

## Tenant safety

Every envelope includes `tenantId`; worker restores `AuthorisedWorkContext` before handler runs.

## Idempotency

Handlers keyed by `(tenantId, kind, idempotencyKey)` — duplicates no-op.

## Hosting requirements (owner)

- Staging Postgres with `pgmq` enabled (owner SQL).
- Worker host with `DATABASE_URL_APP`, JWT not required for poll role if using dedicated worker DB role.
- Health: worker exposes `/worker/health` locally; not merged into API liveness.

## Disposable worker script

`scripts/workers/disposable-worker-loop.mjs` — **sketch only**; exits when `BOMI_WORKER_POLL_URL` unset.

---

**No pgmq activation in this slice.**