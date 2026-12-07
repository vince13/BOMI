# BOMI-IMPL-017 — Consolidated Package Closure Submission 001

**Date:** 7 December 2026. **Mandate:** End-to-end package-closure programme (single handback).  
**Package status:** **NOT ACCEPTANCE-READY** (owner package acceptance not recorded).  
**IMPL-017:** WP01–WP04 remain individually **OWNER-ACCEPTED**; historical acceptance records unchanged.

**Supersedes for closure planning:** incremental handbacks; primary living artefacts remain WP acceptance records + evidence below.

**Related:** `BOMI-IMPL-017-PACKAGE-CLOSURE-REVIEW.md`, `BOMI-IMPL-017-RESIDUAL-RECONCILIATION-001.md`, `BOMI-STAGING-PROVISIONING-RECOVERY-001.md`, `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`, `BOMI-IMPL-017-MIGRATION-EXECUTION-PLAN-001.md`, `BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md`.

**End-to-end execution (7 Dec 2026):** Local pooler **PASS**; WP04 orchestrator **PASS**; all authorised local/disposable work **complete**.  
**Hosted execution (7 Dec rev.6):** DB + pooler **PASS**; **C-14–C-15, C-17 (qualified)**; **C-16 PARTIAL** (A1/A8/A9 + hosted seed; A2–A7 pending live API); **WP05 IN PROGRESS** — `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md`. Billing tier **pending dashboard** — `BOMI-IMPL-017-FREE-TIER-BILLING-VERIFICATION-001.md`. **NOT ACCEPTANCE-READY**. **C-18 not recorded.**

---

## 1. Final closure matrix

Legend: **DONE** | **PASS** | **FAIL** | **BLOCKED** | **NOT EXECUTED** | **PLATFORM** (not IMPL-017 closure) | **AUTH** = needs separate owner authorisation.

| ID | Requirement | Source | Status | Depends on | Method / evidence | Authorised? |
| -- | ----------- | ------ | ------ | ---------- | ----------------- | ----------- |
| C-01 | Stage 1 scope delivered (WP01–WP04) | Scope 001, IMPL-017 | **DONE** | — | WP owner-acceptance records | Yes |
| C-02 | Migration independent review (`0015`/`015`/`0016`/`016`) | Migration review 001 | **PASS** (with conditions) | — | `BOMI-IMPL-017-MIGRATION-INDEPENDENT-REVIEW-001.md` | Yes |
| C-03 | Disposable onboarding DB invariants (WP01/WP02/WP04) | WP evidence | **PASS** | — | `npm run test:onboarding-wp04` **PASS** (7 Dec; harness uses `applyReviewedSqlBaseline`) | Yes |
| C-04 | Local rollback rehearsal `0015`–`016` apply → teardown → re-apply | Closure review §3 | **PASS** (7 Dec re-run) | — | `impl017-local-rollback-rehearsal.mjs` → `BOMI-IMPL-017-LOCAL-ROLLBACK-REHEARSAL-001.md` | Yes |
| C-05 | Full `0016` platform rollback verification | Closure review §3 | **PASS** (7 Dec re-run) | — | `impl017-0016-full-rollback-verification.mjs` → `BOMI-IMPL-017-0016-FULL-ROLLBACK-VERIFICATION-001.md` | Yes |
| C-06 | Local Supabase stack + baseline `0001`–`0014` | Staging recovery | **PASS** | Docker | Option A harness; `apply-reviewed-sql-baseline.mjs` @ `54352`; recovery §3.3 | Yes |
| C-07 | Baseline preflight §2.2 (pre-onboarding catalogue) | Preflight 001 | **PASS** (on baseline-only DB) | C-06 | `bomi-staging-preflight-queries.mjs` | Yes |
| C-08 | Option A harness (Supabase-shaped migration role) | Owner 7 Dec | **PASS** | — | `reviewed-sql-baseline.mjs`; SQL files unchanged | Yes |
| C-09 | Tenant isolation + session lifecycle regression | IMPL-001+ | **PASS** | C-08 | `npm run test:isolation` (uses shared baseline apply) | Yes |
| C-10 | Jest + WP04 structural / WP02 matrix | WP04 | **PASS** | — | `npm test` 100 passed; WP04 orchestrator **PASS** | Yes |
| C-11 | Playwright PWA (mock API) | WP03/WP04 | **PASS** | — | 15/15 documented in WP04 acceptance | Yes |
| C-12 | Transaction pooler + GUC + `SET LOCAL ROLE` on **local Supavisor 54353** | Session GUC programme | **PASS** | `pooler-dev` tenant | `bomi-staging-pooler-rehearsal.mjs` — user `{role}.pooler-dev`, `sslmode=disable` (not full **R9** closure — **PLATFORM** remains OPEN) | Yes |
| C-13 | Docker cold-start DNS / health | Staging recovery | **DOCUMENTED** | Ops | `--dns-resolver https`, `--ignore-health-check` in README + recovery §1 | Yes |
| C-14 | **Hosted** Supabase **Free** project identity ($0) | Preflight §1 | **PASS** | **AUTH-FREE** | `wadhuazwjgyvdcfceunu`; evidence §1 | Yes |
| C-15 | **Hosted/staging** apply `0015`–`016` | Execution plan | **PASS** | C-14 | Head `ONBOARDING_THROUGH_0016`; evidence §2 | Yes |
| C-16 | **Hosted/staging** assurance (Nest + PG + PWA live) | Assurance plan | **PARTIAL** | C-15 | A1/A8/A9 **PASS**; hosted seed **PASS**; PWA URL live; A2–A7 **NOT EXECUTED** (API deploy + JWT) — WP05 evidence 001 | **PKG-BLOCKER** |
| C-17 | **Manual** backup / restore on hosted Free (no PITR) | Approval §6 | **PASS (limited)** | C-14 | `.local/backups/` + restore drill; no PITR claim | Yes |
| C-18 | Package-level owner acceptance | IMPL-017 | **NOT RECORDED** | C-15, C-16 recommended | Separate owner decision | **AUTH** |
| C-19 | **R9** open | IMPL-014, residuals | **PLATFORM** | Platform programme | Not closable via IMPL-017 | No waiver |
| C-20 | **RES-1–8** open | Inherited | **PLATFORM** | — | Residual reconciliation §2 | No waiver |
| C-21 | **R2 / RES-2** (evidence bytes) | Deferred | **PLATFORM** + **PKG-TRACKED** | PLAT-R2 | Metadata-only onboarding sources | No R2 proof claimed |
| C-22 | **`authority_limits.enforcement = not_enforced`** | Stage 1 scope | **PLATFORM** | — | Explicit in scope | No waiver |
| C-23 | Repo-wide Prettier | WP02–WP04 | **FAIL** (77 files) | Hygiene task | `npm run format:check`; **not** original IMPL-017 acceptance criterion — **PKG-TRACKED** | Documented |

### 1.1 Definitive acceptance criteria (original → evidence)

| Original requirement | Mandatory for **package**? | Evidence | Gap / action |
| -------------------- | -------------------------- | -------- | ------------ |
| WP01 persistence + RLS + migrations reviewed | Yes (via WP acceptance) | WP01 OWNER-ACCEPTED + disposable | None for WP |
| WP02 APIs + permissions + tenant reviewer | Yes | WP02 OWNER-ACCEPTED + matrix PASS | None for WP |
| WP03 PWA + a11y + mock journey | Yes | WP03 OWNER-ACCEPTED + Playwright 15/15 mock | Live API not claimed |
| WP04 regression + integrity | Yes | WP04 OWNER-ACCEPTED + `test:onboarding-wp04` **PASS** | None for WP |
| Package: migration on **hosted Free staging** + hosted assurance | Yes (closure review §8) | Disposable only | **AUTH-FREE approved**; execution **blocked** on provision + evidence |
| Package: owner sign-off | Yes | Not recorded | **AUTH-C18** after ACCEPTANCE-READY |
| R9 / RES / authority_limits | No (PLATFORM) | OPEN | Document; do not close via IMPL-017 |

### Dependency graph (summary)

```mermaid
flowchart TD
  WP[WP01-04 ACCEPTED] --> MIG_REV[Migration review PASS]
  MIG_REV --> DISP[Disposable migration evidence PASS]
  DISP --> LOCAL_STG[Local bomi-staging baseline PASS]
  LOCAL_STG --> POOL[C-12 Pooler rehearsal PASS]
  POOL --> HOST_AUTH[Hosted migration on Free]
  HOST_PROV[AUTH-FREE Provision bomi-staging] --> HOST_AUTH
  HOST_AUTH --> HOST_ASSURE[Hosted assurance]
  HOST_ASSURE --> PKG_ACC[AUTH Package acceptance]
  PLATFORM[R9 RES authority_limits PLATFORM] -.-> PKG_ACC
```

---

## 2. Work completed in this programme (7 Dec 2026)

| Area | Action |
| ---- | ------ |
| Closure synthesis | This document + matrix |
| Baseline / Supabase | Option A harness (prior tranche); baseline on `bomi-staging` **PASS** |
| Pooler | Root cause: local tenant external_id **`pooler-dev`** (not `project_id`); rehearsal **PASS** |
| WP04 harness | `onboarding-wp01/wp04-disposable-gaps` use `applyReviewedSqlBaseline`; orchestrator **PASS** |
| Migration evidence | `impl017-0016-full-rollback` + `impl017-local-rollback-rehearsal` **PASS** |
| Hosted pack (Free) | `BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md` rev.3; `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md`; `hosted-free-backup.mjs` |

### Files created or modified (this mandate tranche)

| File | Change |
| ---- | ------ |
| `docs/implementation/BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` | **New** — consolidated closure |
| `scripts/database/bomi-staging-pooler-rehearsal.mjs` | Pooler rehearsal **PASS** |
| `scripts/database/onboarding-wp01-disposable-test.mjs` | Baseline via shared harness |
| `scripts/database/onboarding-wp04-disposable-gaps.mjs` | Baseline via shared harness |
| `docs/implementation/BOMI-IMPL-017-HOSTED-APPROVAL-REQUEST-001.md` | **New** — consolidated hosted approval |
| `scripts/database/reviewed-sql-baseline.mjs` | Option A (prior authorised tranche) |
| `scripts/database/apply-reviewed-sql-baseline.mjs` | Wrapper |
| `scripts/database/apply-reviewed-sql-baseline-disposable-test.mjs` | Disposable matrix |
| `scripts/database/tenant-isolation.mjs` | Shared baseline apply |
| `package.json` | `test:baseline-disposable` |
| `docs/implementation/BOMI-STAGING-PROVISIONING-RECOVERY-001.md` | Validation + R-01/R-03 |
| `infrastructure/staging/README.md` | Runbook |

**Reviewed migration SQL (`0001`–`0016`, policies):** **unchanged** in this programme.

---

## 3. Validation commands and results

| Command | Result | Notes |
| ------- | ------ | ----- |
| `node scripts/database/apply-reviewed-sql-baseline-disposable-test.mjs` | **PASS** | Superuser disposable |
| `DATABASE_ADMIN_URL=…54352… node scripts/database/apply-reviewed-sql-baseline.mjs` | **PASS** | Non-superuser Supabase `postgres` |
| `DATABASE_ADMIN_URL=…54352… node scripts/database/bomi-staging-preflight-queries.mjs` | **PASS** | Pre-onboarding catalogue |
| `DATABASE_ADMIN_URL=…54352… node scripts/database/bomi-staging-pooler-rehearsal.mjs` | **PASS** | `pooler-dev` tenant; `bomi_login.pooler-dev`; PG **17.12** |
| `node scripts/database/impl017-0016-full-rollback-verification.mjs` | **PASS** | 0 FAIL |
| `node scripts/database/impl017-local-rollback-rehearsal.mjs` | **PASS** | 0 FAIL lines |
| `npm run test:isolation` | **PASS** | ~148s |
| `npm test` | **PASS** | 29 suites, 100 tests |
| `npm run test:onboarding-wp04` | **PASS** | ~82s; 5 steps; retries on WP01/gaps |
| `pnpm typecheck` | **PASS** | |
| `npm run lint` | **PASS** | `wa` unused removed |
| `npm run format:check` | **FAIL** | 77 files — repo-wide drift; not IMPL-017 criterion |

---

## 4. Migration and rollback evidence (consolidated)

| Environment | Forward `0015`→`016` | Rollback / re-apply | Claim |
| ----------- | -------------------- | -------------------- | ----- |
| Disposable Docker (isolation port **54329** / rehearsal **54344** / rollback **54345**) | **PASS** | Local rehearsal + full `0016` platform rollback **PASS** | Local only |
| Local `bomi-staging` **54352** | **Baseline only** (`0001`–`0014`); onboarding **not applied** (preserves preflight + avoids unauth staging migration narrative) | N/A | Baseline provisioned |
| Hosted / shared | **NOT EXECUTED** | **NOT EXECUTED** | **No claim** |

**Pooler (C-12):** Local Supavisor tenant in `_supabase._supavisor.tenants` has **`external_id = pooler-dev`**. Connect as **`{db_user}.pooler-dev`** with `sslmode=disable`. Rehearsal validates transaction-local GUCs, `SET LOCAL ROLE`, RLS, NOINHERIT, concurrent clients. **R9 platform residual remains OPEN** — this is session-context evidence only, not hospitality/TEMP/R9 closure.

---

## 5. Hosted assurance

**Status:** **NOT EXECUTED** — **AUTH-FREE + migration/assurance approved** on Supabase Free (`HOSTED-APPROVAL-REQUEST-001.md` §8). Awaiting provision + evidence.

**Summary requirements:**

| Item | Requirement |
| ---- | ------------- |
| Product | **Supabase Free** project **`bomi-staging`** — **$0**; Pro/PITR/paid add-ons **denied** |
| Identity | Project ref, region (`eu-central-1` preferred), tier **Free**, label `staging` in `infrastructure/staging/README.md` |
| Database | Migrations `0001`–`0014` then `0015`–`016` per execution plan |
| Pooler | Transaction mode; `{role}.{project-ref}`; `bomi_login` LOGIN password in secret store |
| Backup | **Manual** `pg_dump` pre/post (`npm run db:hosted-free-backup`); optional restore drill to disposable PG — **no PITR claim** |
| API / PWA | Staging deploy of Nest (IMPL-014) + onboarding (WP02) + PWA (IMPL-016/WP03) |
| Assurance | `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md` after onboarding apply |

---

## 6. Platform residuals vs package blockers

| Item | Class | Package closure impact |
| ---- | ----- | ------------------------ |
| R9, RES-1–8, authority_limits | **PLATFORM** | Must stay **OPEN**; package may document, not close |
| R2 / RES-2 | **PLATFORM** + **PKG-TRACKED** | Do not claim evidence byte retention |
| Prettier drift | **PKG-TRACKED** | Owner may accept with debt or require hygiene PR |
| Hosted migration + assurance | **PKG-BLOCKER** | Required for **ACCEPTANCE-READY** per closure review §8 |
| Hosted migration + assurance | **PKG-BLOCKER** | Only remaining technical gate for ACCEPTANCE-READY |
| Package owner sign-off | **PKG-BLOCKER** | **AUTH-C18** after ACCEPTANCE-READY |

---

## 7. Outstanding owner approvals

| ID | Approval | Reason |
| -- | -------- | ------ |
| **AUTH-FREE** | Supabase **Free** `bomi-staging` + execute migrations/assurance | **OWNER-APPROVED 7 Dec 2026** — `HOSTED-APPROVAL-REQUEST-001.md` |
| **Pro / PITR / paid** | **Denied** | Owner directive IMPL-017 Free only |
| **AUTH-C18** | **IMPL-017 package acceptance** | After ACCEPTANCE-READY only |
| **AUTH-OPT** | Repo-wide Prettier (77 files) | Not package criterion |
| **CLI login** | `supabase login` or token | **Outstanding** — blocks C-14 provision |

**All locally authorised work is complete.** C-14–C-17 require hosted Free project + recorded execution; package cannot be ACCEPTANCE-READY without that evidence.

---

## 8. Final recommendation — **Outcome B: NOT ACCEPTANCE-READY**

**Exact remaining blockers (evidence-backed):**

1. **C-14–C-17** — No hosted Free project provisioned; no hosted migration, assurance, or manual backup evidence — **CLI authentication required**; tier approval **granted** ($0).
2. **C-18** — Package owner acceptance not recorded — **indispensable** after technical ACCEPTANCE-READY.

**Not blockers:** C-01–C-13, C-19–C-22 (PLATFORM open by design). C-23 Prettier (77 files) — pre-existing repo drift; **77 files** include docs/scripts across repo; **not** introduced solely by IMPL-017; **not** a package acceptance criterion.

**Completed authorised work:** WP04 orchestrator **PASS**; pooler rehearsal **PASS**; disposable migration/rollback **PASS**; isolation **PASS**; local staging baseline **PASS**.

---

## 9. Proposed final owner-acceptance record (draft — do not use until ACCEPTANCE-READY)

```text
BOMI-IMPL-017 — PACKAGE ACCEPTANCE (DRAFT — NOT ISSUED)

Preconditions not met as of 7 Dec 2026:
- C-14–C-17 not executed (CLI auth → provision Free → runbook)
- AUTH-FREE approved; Pro/PITR denied
- Hosted assurance NOT EXECUTED
- C-12 local pooler PASS; R9 PLATFORM residual still OPEN

When preconditions are met, owner may record:
"BOMI-IMPL-017 Reusable Business Onboarding Foundation (Stage 1) PACKAGE ACCEPTED,
 with PLATFORM residuals R9, RES-1–8, authority_limits.enforcement=not_enforced,
 and R2 metadata-only limitations explicitly OPEN."
```

---

## 10. Register updates (7 Dec rev.3)

**Updated:** `implementation-register.md` and `approval-register.md` — Free tier **OWNER-APPROVED**; C-14–C-17 **not executed**; package **not** accepted (no C-18).

**IMPL-017 (current register status):** **OWNER-ACCEPTED (C-18, 7 Dec 2026)** — `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`. Historical closure matrix text above is preserved; update registers for present status only.

---

## 11. Hosted execution readiness (Supabase Free — $0)

| Artefact | Status |
| -------- | ------ |
| Approval rev.3 (Free tier; Pro/PITR denied) | **OWNER-APPROVED** |
| `BOMI-IMPL-017-FREE-TIER-FEASIBILITY-001.md` | **COMPLETE** |
| Runbook rev.3 + head check + apply gate + post-check + `db:hosted-free-backup` | **COMPLETE** |
| Onboarding SQL | **Unchanged** (reviewed files) |
| `supabase login` / org + project allocation check | **BLOCKED** — AccessTokenRequiredError |
| Hosted provisioning / C-14–C-17 | **NOT EXECUTED** |

## 12. Next actions (ordered)

1. Owner/maintainer: `npm exec supabase -- login`; `orgs list`; `projects list` (≤ 2 active Free).  
2. Create **Free** `bomi-staging` `eu-central-1` per runbook §1 — **no paid flags**.  
3. Record ref in `infrastructure/staging/README.md`; set `DATABASE_ADMIN_URL` in secret store.  
4. Runbook §3–8: head check → baseline if needed → pre backup → onboarding → post-check → post backup.  
5. Hosted pooler rehearsal (`{role}.{project-ref}`).  
6. Hosted assurance plan; update this matrix with **actual** logs.  
7. Recommend **ACCEPTANCE-READY** if C-14–C-17 satisfied; then **AUTH-C18** only.