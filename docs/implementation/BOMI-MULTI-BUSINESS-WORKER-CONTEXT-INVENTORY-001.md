# Worker / background operating-context inventory — Tranche 3

**Date:** 30 December 2026  
**Status:** Implementation started (local)

## Entry points

| Component | Business context today | Tranche 3 action |
|-----------|------------------------|------------------|
| `OutboxJobWorker` | `tenantId` on envelope only | Callers must wrap handlers with `runJobWithWorkerOperatingContext` |
| `PostgresOutboxJobQueue` | Payload JSON (convention) | Require `operatingBusinessId` + `actorUserAccountId` for business-scoped jobs |
| `startOutboxWorkerIfConfigured` | **Wired (Tranche 3.1)** | `OutboxJobWorker` uses `runJobWithWorkerOperatingContext`; legacy `health.ping` / `evidence.confirm` without payload skip runner |
| `notification-worker` | Commerce notifications | **Deferred:** tenant/storefront worker role; no business id in context row — system/commerce classification |
| `ai-task-worker` / `ai-schedule-runner` | Separate DB role | **Deferred:** AI task scope propagation |
| Cron / Render workers (hosted) | Not in scope | **Hosted not authorised** |

## Payload contract (`worker-operating-context.ts`)

| Field | Required | Purpose |
|-------|----------|---------|
| `operatingBusinessId` | Business-scoped jobs | Sets `bomi.operating_business_id` after `actor_may_operate_business` |
| `actorUserAccountId` | Business-scoped jobs | Sets `bomi.user_account_id` for grant checks |
| `systemScope: true` | System jobs | Clears operating business; no business validation |

## Tests

- `multi-business-tranche3-http-database.spec.ts` — Gate B (GUC set/clear/isolation)  
- `multi-business-tranche31-outbox-worker.spec.ts` — `OutboxJobWorker` + context runner  
- **Pending:** notification + AI worker adapters when product maps jobs to operating business