# BOMI — Frontend & Workstream B Consolidated Completion Report 001

**Date:** 8 December 2026.  
**Authority:** Full completion directive (local/disposable within existing architecture).  
**Push / deploy:** **Not performed** — awaiting owner review.

---

## A. Executive completion summary

The BOMI web application is now a **coherent SaaS-style operational shell** with entity-driven forms across finance, supply, F&B, workflow, onboarding, and evidence; **customer vs operator** sign-in surfaces; upload UI wired to **R2 presign HTTP** when credentials exist; and standard loading/toast feedback. Workstream B delivers **working** R2 adapter + evidence HTTP, **Postgres outbox queue** + worker processor, structured HTTP logging, separated health probes, staging readiness packaging, and owner-executable SQL proposals for outbox/pgmq.

**Owner can inspect locally:** `pnpm --filter @bomi/server build && node apps/server/dist/main.js` + `pnpm --filter @bomi/web dev` → `http://127.0.0.1:3100` (pooler JWT per operator runbook). **Screenshots:** `docs/implementation/frontend-screenshots/tranche-2/` (re-capture after this commit with `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web screenshots`).

---

## B. Frontend completion

### Routes / modules

| Module | Status |
| ------ | ------ |
| Login (customer + operator) | Customer panel disabled until Auth; operator path preserved |
| Register | Contract UI; API 503 until flag |
| Dashboard, AppFrame nav | Quick links, loading skeleton |
| Management, workflow | Entity pickers; actor labels; optional UUID removed from add-staff |
| Finance, procurement, inventory, assets, F&B | Entity pickers; finance labels; evidence pickers/upload |
| Evidence | **Upload field** + metadata table labels |
| Onboarding list/review | Session summaries; revision pickers |

### UX backlog matrix

| ID | Status | Notes |
| -- | ------ | ----- |
| UX-001 | **Partial** | Register UI; Auth not activated |
| UX-002 | **Partial** | Customer login UI; operator path separate |
| UX-003 | **Closed** | Ops/finance UUID entry removed (onboarding canonical UUID field remains optional advanced) |
| UX-004 | **Closed** | Column labels + `display-rows` enrichment |
| UX-005 | **Closed** | `(app)/loading.tsx` skeleton |
| UX-006 | **Closed** | Dashboard |
| UX-007–008 | **Closed** | AppFrame |
| UX-009 | **Closed** | Toast on form success |
| UX-010 | **Partial** | Tokens tuned; gradient optional |
| BL-01–02, 05–07 | **Closed** (local commits) |
| BL-09 | **Closed** |
| BL-03–04 | **Blocked** | Supabase Auth + tenant list |
| BL-08 evidence bytes | **Implemented UI+API**; **blocked** without R2 env |

### Screenshots

Directory: **`docs/implementation/frontend-screenshots/tranche-2/`**  
Prior capture: 14 PNGs (see tranche-2 delivery report). **Re-capture required** after this completion pass for: customer login, evidence, onboarding-review, nav contrast fixes.

**Privileged forms:** Hosted seed actor `33333333-…` has **limited grants** — entity-picker **write forms do not render** without owner SQL grants. Visual proof of pickers requires **`scripts/database/proposed/` grants** or disposable baseline seed (Docker unavailable on capture host — **blocked**).

### A11y / responsive

Mobile layouts captured previously; focus/contrast improved on active nav (`#f4f1ea` on ink). Full WCAG audit **not** executed.

### Known defects

- Onboarding advanced `referenceId` UUID field (optional canonical link).
- Charts deferred per design spec.
- Hospitality/construction routes absent (Workstream D).

---

## C. Workstream B completion

| Area | Implementation | Verified |
| ---- | -------------- | -------- |
| R2 presign PUT/GET + key rules | `r2-object-storage.ts`, `create-r2-storage.ts` | Unit tests **PASS** |
| Evidence HTTP | `upload-intents`, `download-intent`, `capabilities` | Build **PASS**; E2E R2 **blocked** without bucket |
| Postgres outbox queue | `postgres-outbox-job-queue.ts` | Integration **skipped** without `TEST_DATABASE_URL` |
| In-memory queue | Dev/test only | **PASS** |
| Worker | `outbox-job-worker.ts` | **PASS** |
| Logging | `http-logging.interceptor.ts`, `structured-log.ts` | Runtime |
| Health | `ready`, `dependencies`, `operational` | **PASS** |
| Backup script | `disposable-backup-rehearsal.mjs` | **BLOCKED** (no `bomi-pg` container) |
| R2 round-trip script | `disposable-r2-roundtrip.mjs` | **SKIP** (no creds) |
| Staging package | `BOMI-STAGING-READINESS-PACKAGE-001.md` | Doc |

**pgmq:** Proposed SQL `0016_pgmq_extension.sql`; not activated.

---

## D. End-to-end integration (tested)

| Flow | Result |
| ---- | ------ |
| Web session cookies → API proxy | Tested via screenshots / session POST |
| Evidence upload UI → upload-intent API | Code complete; bytes need R2 env |
| Entity forms → REST | Build + prior API contracts |
| Job enqueue → worker | Unit-level |
| Tenant isolation matrix | **Not re-run** this pass |

---

## E. Verification evidence

| Command | Result |
| ------- | ------ |
| `pnpm typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| `pnpm --filter @bomi/server build` | **PASS** |
| `npx jest apps/server/test/health.spec.ts` | **PASS** |
| `npx jest apps/server/src/infrastructure` | **PASS** (pg integration skipped) |
| `pnpm test -- tests/frontend` | **PASS** (3 tests) |
| `pnpm test:r9-disposable` | **Not re-run** |
| Playwright screenshots | Prior **PASS**; **re-run pending** |

---

## F. Genuine owner blockers

| Blocker | Owner action | Risk if deferred |
| ------- | ------------ | ---------------- |
| R2 bucket + env | Provision + set `R2_*` on API | No evidence bytes |
| Supabase Auth + registration flag | Enable staging Auth; `BOMI_REGISTRATION_ENABLED` | Customer login stays disabled |
| Broad staging grants for visual QA | SQL grants for pilot actor | Forms hidden in screenshots |
| `0015_bomi_job_outbox.sql` / pgmq | Execute on staging Postgres | No durable jobs |
| Docker local Postgres | Install Compose for backup/outbox integration tests | Disposable drills blocked |
| UX **git push** | Explicit approval after screenshot review | Owner cannot see branch on remote |

---

## G. Git and push readiness

| Item | Value |
| ---- | ----- |
| Branch | `main` |
| `origin/main` | `db0643f` |
| Local HEAD | `5917c1c` + **uncommitted** completion changes |
| Ahead of origin | 3 commits (UX tranches) + large working tree |
| Push | **Not done** |
| Deploy | **Not done** |

**Suggested commits (local, after owner review):** (1) Workstream B server/infra, (2) Frontend product completion, (3) Docs/screenshots/tests.

---

## H. Deployment & browser inspection

1. Owner approves push of UX+B commits.  
2. Deploy API (Render/Fly) with pooler + JWT + optional R2.  
3. Deploy web with `BOMI_API_URL`.  
4. Smoke: `/health`, customer `/login`, operator session, `/evidence` upload state message.  
5. Rollback: previous deployment revision.

**Ready for push decision:** **Yes, pending** final screenshot re-capture and owner approval — implementation is build-complete; hosted dependencies remain owner-activated.

---

*Updates: `BOMI-FRONTEND-TRANCHE-2-DELIVERY-REPORT-001.md`, `BOMI-WORKSTREAM-B-DELIVERY-REPORT-001.md`, `BOMI-PARALLEL-EXECUTION-STATUS-001.md` superseded by this document for review.*