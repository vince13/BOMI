# BOMI — Workstream B Delivery Report 001

**Date:** 8 December 2026 (verification pass).  
**Classification:** Local / disposable / **staging-ready design** — not production-complete.

---

## 1. Implemented (local)

| Capability | Evidence |
| ---------- | -------- |
| R2 PUT/GET presign adapter | `r2-object-storage.ts`, `create-r2-storage.ts`, unit tests |
| R2 staging requirements + CORS doc | `BOMI-R2-STAGING-REQUIREMENTS-001.md` |
| R2 round-trip script (owner-run) | `scripts/r2/disposable-r2-roundtrip.mjs` — exits 2 without credentials |
| `JobQueuePort` + **`InMemoryJobQueue` (test only)** | `in-memory-job-queue.spec.ts` |
| pgmq production design | `BOMI-PGMQ-QUEUE-DESIGN-001.md` |
| Structured JSON logs | `structured-log.ts` |
| OTEL design (probe ≠ pipeline) | `BOMI-OTEL-INTEGRATION-DESIGN-001.md` |
| Config readiness | `GET /health/ready` — `kind: configuration` |
| Dependency readiness | `GET /health/dependencies` — `not_probed` unless `BOMI_DEPENDENCY_PROBE=1`; real `SELECT 1` when enabled |
| Backup rehearsal script | `scripts/ops/disposable-backup-rehearsal.mjs` |
| GATE-STAGING checklist | `BOMI-GATE-STAGING-CHECKLIST-001.md` |

---

## 2. Disposable test evidence

| Test / script | Result |
| ------------- | ------ |
| `r2-object-storage.spec.ts` | **PASS** (incl. expiry + tenant prefix + GET intent) |
| `in-memory-job-queue.spec.ts` | **PASS** |
| `dependency-probe.spec.ts` | **PASS** |
| `health.spec.ts` | **PASS** (configuration vs dependency separation) |
| `disposable-backup-rehearsal.mjs` | **FAIL** — no local `bomi-pg` container (Docker Compose unavailable on host) |
| `disposable-r2-roundtrip.mjs` | **SKIP** — R2 env not configured (expected) |

---

## 3. Production gaps (honest)

| Gap | Owner action |
| --- | ------------ |
| Live R2 bucket + CORS | Cloudflare provision + env on API |
| HTTP upload/confirm endpoints | Next implementation slice |
| pgmq worker process | Hosted SQL + worker service (ADR-002) |
| OTEL exporter connected | ADR-011 vendor + deploy wiring |
| Hosted backup drill | Supabase + paired R2 restore |
| Dependency probes in LB | Enable `BOMI_DEPENDENCY_PROBE=1` only when DB URL is production-safe |

---

## 4. Hosted configuration package (prepared, not applied)

See: `BOMI-R2-STAGING-REQUIREMENTS-001.md`, `BOMI-GATE-STAGING-CHECKLIST-001.md`, `BOMI-BACKUP-RECOVERY-REHEARSAL-001.md`, `BOMI-OTEL-INTEGRATION-DESIGN-001.md`, `BOMI-PGMQ-QUEUE-DESIGN-001.md`.

**Not executed:** bucket creation, env changes, worker deploy, OTEL vendor, hosted SQL, production deploy.

---

## 5. Frontend coordination

- Evidence pickers use metadata API only; presign HTTP still required for file upload UX.
- `/health/ready` must not be interpreted as R2 or worker live status.