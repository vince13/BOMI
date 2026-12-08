# BOMI — GATE-STAGING Checklist 001

**Date:** 8 December 2026.  
**Purpose:** Owner-executable pre-flight before synthetic-data staging operation. No production client data.

---

## 1. Security and identity (Workstream A)

| # | Item | Evidence | Owner action |
| - | ---- | -------- | ------------ |
| S1 | R9 disposable matrix PASS | `pnpm test:r9-disposable` log | None if green |
| S2 | Hosted HTTP assurance (where configured) | `pnpm test:hosted-assurance` | Optional hosted creds |
| S3 | R9 criterion 7 (catalog/pooler) | Workstream A report | **Hosted SQL** if open |
| S4 | Interim HS256 documented | ADR-004, mint runbook | Approve Supabase Auth cutover separately |
| S5 | `authority_limits` | Spec only — `not_enforced` | Explicit activation decision later |

## 2. Application hosts

| # | Item | Evidence | Owner action |
| - | ---- | -------- | ------------ |
| H1 | API binds `0.0.0.0:$PORT` on Render/Fly | Deploy config review | Provision staging API |
| H2 | Next.js staging with server-side session cookies | `apps/web` middleware | Vercel/Render staging project |
| H3 | Registration disabled | `BOMI_REGISTRATION_ENABLED` unset/false | **Do not enable** until Auth approved |
| H4 | CORS / proxy only to approved API origin | `next.config` rewrites | Set `BOMI_API_URL` |

## 3. Data plane

| # | Item | Evidence | Owner action |
| - | ---- | -------- | ------------ |
| D1 | Staging Postgres (synthetic) | `environments.md` | Create Supabase staging |
| D2 | Migrations applied via owner role | Migration runbook | **Owner executes SQL** |
| D3 | R2 private bucket | `BOMI-R2-LIFECYCLE-RUNBOOK-001.md` | Cloudflare bucket + env vars |
| D4 | Backup policy | `backup-and-recovery.md`, ADR-013 | RPO/RTO decision |

## 4. Operations

| # | Item | Evidence | Owner action |
| - | ---- | -------- | ------------ |
| O1 | `/health` liveness | Load balancer check | Configure probe |
| O2 | `/health/ready` config probe | Workstream B delivery report | Alert on `degraded` |
| O3 | Structured JSON logs | `structured-log.ts` | Wire log drain on host |
| O4 | OTEL exporter (optional staging) | `OTEL_EXPORTER_OTLP_ENDPOINT` | ADR-011 vendor choice |
| O5 | Worker process | `ADR-008`, disposable worker script | Fly worker / Render worker service |
| O6 | Monitoring redaction audit | `monitoring.md` | Before exposing staging publicly |

## 5. UX gate (frontend tranche)

| # | Item | Evidence | Owner action |
| - | ---- | -------- | ------------ |
| U1 | Visual screenshots (desktop + mobile) | `frontend-screenshots/tranche-2/` | Review vs design spec |
| U2 | Entity pickers on ops forms (BL-09) | Tranche 2 report | Accept local UX commits before push |
| U3 | Onboarding registration contract | 503 until flag | Enable only with Auth |

---

**Exit:** Staging serves synthetic tenants, registration remains off, evidence bytes round-trip on R2, workers drain test queue, backup rehearsal documented, frontend tranche reviewed.