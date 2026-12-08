# BOMI — Frontend & Workstream B Consolidated Completion Report 001

**Date:** 8 December 2026 (final local reconciliation pass).  
**Authority:** Final local reconciliation and push-readiness review.  
**Push / deploy in this session:** **Not performed.**

---

## A. Executive summary

Local reconciliation is **complete** for build, disposable database integration, tenant isolation, R9 matrix, and a **fresh Playwright screenshot pass** (system Chrome on macOS). The PWA presents customer vs operator sign-in, operational modules, evidence upload UI, and honest unavailable states when R2 or permissions are missing. Workstream B code paths (R2 adapter, evidence HTTP, Postgres outbox queue, worker, structured logging, health probes) are **build-verified**; durable jobs and evidence bytes remain **owner-hosted** activations.

**Push recommendation:** **Ready for owner source-control approval** — four commits since Workstream A base `db0643f` are reviewable on `main`; this pass adds further local commits (tests, screenshot script fix, refreshed PNGs, report). No force-push or history rewrite was used.

---

## B. Final screenshot inventory

**Directory:** `docs/implementation/frontend-screenshots/tranche-2/`

**Procedure:** `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web screenshots` with API on `:4000`, `next start` on `:3100` (clean `apps/web/.next` build), `NODE_TLS_REJECT_UNAUTHORIZED=0` for pooler SSL, credentials from gitignored `.local/browser-test-creds.json`.

**Actor:** Hosted assurance **administrator** JWT — subject `66666666-6666-4666-8666-666666666666` (maps to seed admin user account `55555555-…` via `bootstrap_grant_administrator`). Not the limited submitter subject `33333333-…`. Permissions were **not** weakened.

| File | Status | Visual finding |
| ---- | ------ | -------------- |
| `login-customer-desktop.png` | **PASS** | Customer panel; email/password disabled until staging Auth |
| `login-operator-desktop.png` | **PASS** | Operator assurance path with tenant + token fields |
| `register-desktop.png` | **PASS** | Registration UI; API remains gated |
| `dashboard-desktop.png` / `dashboard-mobile.png` | **PASS** | AppFrame, quick links, responsive shell |
| `management-desktop.png` / `management-mobile.png` | **PASS** | Staff/permissions views |
| `workflow-desktop.png` / `workflow-mobile.png` | **PASS** | Tasks/approvals tables |
| `procurement-desktop.png` / `procurement-mobile.png` | **PASS** | Read panels; **no write forms** (see privileged blockers) |
| `inventory-desktop.png` | **PASS** | Inventory read surfaces |
| `food-and-beverage-desktop.png` | **PASS** | F&B module shell |
| `assets-desktop.png` / `assets-mobile.png` | **PASS** | Assets module (new capture) |
| `finance-desktop.png` / `finance-mobile.png` | **PASS** | Finance read panels; **no entity-picker write forms** |
| `onboarding-desktop.png` | **PASS** | Onboarding list |
| `onboarding-review-desktop.png` | **PASS** | Review route discovered from list |
| `evidence-desktop.png` | **PASS** | Upload unavailable without R2; audit **permission_denied** banner (not conflated with empty list) |

**Privileged entity-picker forms:** **BLOCKED (environment)** — Finance and procurement screenshots show data panels with “No records are visible to this actor” and **no** `ApiForm` / `JournalForm` blocks. Root cause: hosted seed tenant `aaaaaaaa-…` lacks operational hierarchy/module grants at scopes where `canAny(permissions, finance.post \| procurement.*, nodes)` is true, even for the bootstrap administrator actor. Fixing this requires **owner SQL** (organisation nodes, module activation, permission grants) on the hosted pooler database — not client bypass. Disposable full baseline + seed was **not** wired to the live PWA API for this capture (would be a separate disposable stack).

**Script fix in this pass:** `signIn()` now uses `/login?mode=operator` (customer default broke automation).

---

## C. Frontend backlog closure

| ID | Status |
| -- | ------ |
| UX-001–002 | **Partial** — UI complete; Auth / registration flags not enabled |
| UX-003–009 | **Closed** (local) |
| UX-010 | **Partial** — tokens applied |
| BL-01–02, 05–07, 09 | **Closed** |
| BL-03–04 | **Blocked** — Supabase Auth |
| BL-08 evidence bytes | **Blocked** — R2 env on API |
| Privileged form visuals | **Blocked** — hosted grants (§B) |

---

## D. Queue and infrastructure verification

| Item | Status | Evidence |
| ---- | ------ | -------- |
| `PostgresOutboxJobQueue` enqueue/poll/ack | **PASS** | Disposable Postgres `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres` — 5 integration cases |
| Tenant id on envelopes | **PASS** | Multi-tenant ordering test |
| `releaseWithBackoff` / retry visibility | **PASS** | Integration test with `visible_at` normalization |
| Dead letter | **PASS** | `recordDeadLetter` + worker unknown kind |
| `OutboxJobWorker` retry + success | **PASS** | Postgres-backed worker test |
| `InMemoryJobQueue` | **PASS** | Unit tests |
| Proposed SQL `0015_bomi_job_outbox.sql` / pgmq `0016` | **NOT RUN** on hosted | Owner executes on staging |
| `pnpm test:isolation` | **PASS** | Disposable Docker matrix including session lifecycle |
| `pnpm test:r9-disposable` | **PASS** | R9-C1–C8 matrix summary |
| R2 unit tests | **PASS** | `r2-object-storage.spec.ts` |
| `disposable-r2-roundtrip.mjs` | **BLOCKED** | No `R2_*` credentials in local env (exit 2 expected) |
| `disposable-backup-rehearsal.mjs` | **PASS** | Ephemeral `bomi-pg` container; dump + template restore |
| Health `/health/ready`, `/health/operational` | **PASS** | `health.spec.ts` |
| Structured HTTP logging | **PASS** | Registered in app module; worker events observed in tests |
| Evidence HTTP controllers | **PASS** | Server build + operational API patterns; no hosted R2 E2E |

**Reproducible outbox integration (owner / CI):**

```bash
docker run -d --rm --name bomi-pg-test -e POSTGRES_PASSWORD=postgres -p 54329:5432 postgres:16-alpine
# wait for pg_isready
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres \
  npx jest apps/server/src/infrastructure/queue/postgres-outbox-job-queue.spec.ts --runInBand
docker stop bomi-pg-test
```

---

## E. Engineering verification (this pass)

| Command | Status |
| ------- | ------ |
| `pnpm typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| `pnpm --filter @bomi/server build` | **PASS** |
| `npx jest apps/server/test/health.spec.ts` | **PASS** |
| `npx jest apps/server/src/infrastructure` | **PASS** (32 tests; postgres suite when `TEST_DATABASE_URL` set) |
| `pnpm test -- tests/frontend` | **PASS** (3 tests) |
| `pnpm test:isolation` | **PASS** |
| `pnpm test:r9-disposable` | **PASS** |

**Diff review (`db0643f..HEAD` + working tree):** No `.env.local` or secrets committed; tenant isolation patterns preserved; no changes to accepted historical implementation decision records; customer login remains explicitly disabled; evidence/audit surfaces show **permission_denied** / R2-unavailable rather than fake success.

---

## F. Git reconciliation

| Item | Value |
| ---- | ----- |
| Branch | `main` |
| Workstream A base (accepted) | `db0643f` — feat(security): Workstream A |
| `origin/main` at reconciliation start | `074c523` (synced with local; owner push occurred earlier — **no push in this agent session**) |
| Commits since `db0643f` (already on branch) | `673fb91` docs UX tranche 0 · `881608f` transpile `@bomi/ui` · `5917c1c` frontend tranche 1 · `074c523` Workstream B + frontend completion |
| New local commits (this pass) | See commit messages after `git log -3` — tests, screenshot tooling, PNGs, report |
| Working tree after commits | Clean |
| Diff since `db0643f` | 110 files, +4776 / −572 lines (approx.; screenshots add binary churn) |
| History rewrite | **Not done** — splitting `074c523` would require force-push |

---

## G. Owner actions (hosted — unchanged)

| Action | Why |
| ------ | --- |
| Provision R2 + `R2_*` on API | Evidence byte upload |
| Enable Supabase Auth + `BOMI_REGISTRATION_ENABLED` | Customer email login |
| Execute `0015_bomi_job_outbox.sql` (+ optional pgmq) | Durable jobs |
| Grant operational permissions + org nodes for visual QA actor | Entity-picker write form screenshots |
| Approve **git push** if remote should match local | Source control only |

---

## H. Push readiness verdict

| Criterion | Result |
| --------- | ------ |
| Builds / typecheck | **PASS** |
| Security / isolation disposable | **PASS** |
| Queue disposable integration | **PASS** |
| Screenshot inventory | **PASS** (privileged write forms **BLOCKED** — documented) |
| Secrets in repo | **PASS** (none) |
| Deploy / hosted SQL / Auth | **NOT AUTHORISED** — not executed |

**Recommendation:** Approve **push** when satisfied with screenshots and commit structure. Next step should be source-control approval, not further implementation planning. Deploy and hosted provisioning remain separate owner decisions.

---

*Supersedes tranche-2 / Workstream B / parallel status delivery reports for review purposes.*