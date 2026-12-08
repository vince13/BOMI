# BOMI — Staging Readiness Package 001

**Date:** 8 December 2026.  
**Scope:** Owner-controlled activation checklist (nothing in this file is executed by agents).

---

## Environment inventory

| Variable | Service | Purpose |
| -------- | ------- | ------- |
| `DATABASE_URL` / `DATABASE_URL_APP` | API | Postgres pooler (app role) |
| `SUPABASE_JWT_*` | API | HS256 interim / future Auth |
| `R2_*` | API | Private evidence bytes |
| `OTEL_EXPORTER_OTLP_*` | API, worker | Telemetry (ADR-011) |
| `BOMI_DEPENDENCY_PROBE` | API | `1` = live DB probe on `/health/dependencies` |
| `BOMI_WORKER_MODE` | API/worker | `outbox` local worker poll (disposable) |
| `BOMI_REGISTRATION_ENABLED` | Web | Must stay **false** until Auth approved |
| `BOMI_API_URL` | Web | Staging API origin |

## Secrets handling

- Store in host secret manager; never in Next.js `NEXT_PUBLIC_*`.
- Rotate R2 keys independently of DB credentials.

## Service dependencies

| Service | Depends on |
| ------- | ---------- |
| Web (Vercel/Render) | API, session cookies |
| API | Postgres, optional R2, optional OTEL |
| Worker | Postgres outbox or pgmq (owner SQL) |

## Migrations (owner order)

1. Reviewed SQL baseline through accepted head.
2. Proposed: `scripts/database/proposed/0015_bomi_job_outbox.sql`.
3. Proposed: `scripts/database/proposed/0016_pgmq_extension.sql` when moving to ADR-008 native queue.

## Health checks

| Endpoint | Use |
| -------- | --- |
| `GET /health` | Liveness |
| `GET /health/ready` | Configuration only |
| `GET /health/dependencies` | DB when `BOMI_DEPENDENCY_PROBE=1` |
| `GET /health/operational` | Combined view |

## Deploy / rollback

1. Deploy API with env; verify `/health` + `/health/ready`.
2. Deploy web; smoke `POST /api/session` (operator) or Auth when live.
3. Rollback: previous deploy revision; no destructive DB rollback without owner runbook.

## Backup / monitoring

See `BOMI-BACKUP-RECOVERY-REHEARSAL-001.md`, `BOMI-OTEL-INTEGRATION-DESIGN-001.md`, `BOMI-GATE-STAGING-CHECKLIST-001.md`.

---

**Classification:** Staging-ready documentation; hosted activation requires owner execution.