# BOMI-IMPL-017 WP04 — Security, Integrity and Regression Verification

**Status: OWNER-ACCEPTED (7 December 2026).** Acceptance: `docs/implementation/BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md`. Package `docs/implementation/BOMI-IMPL-017.md`. **Depends on WP01 ACCEPTED, WP02 OWNER-ACCEPTED, WP03 OWNER-ACCEPTED.** No shared/live migration execution; no deployment; no Git operations recorded here.

## 1. Registered scope confirmation

WP04 is the final sequential work package under `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` §10 and `docs/implementation/BOMI-IMPL-017.md`:

- Consolidated verification and regression across WP01–WP03
- Security/integrity themes: concurrency, rollback/transaction behaviour, no-self-approval, no duplicate canonical writes, no automatic activation, RLS and append-only enforcement, audit reuse, strict Zod/OpenAPI surfaces, PWA contract checks
- Re-run existing WP01/WP02 disposable PostgreSQL matrices and platform Jest/Playwright regressions
- **No new feature scope**; no schema/API/PWA behaviour change beyond verification harnesses

Scope is consistent with the owner-approved Stage 1 plan and IMPL-017 WP04 row; no scope expansion.

## 2. Implementation sequencing (internal)

1. WP03 owner-accepted evidence frozen (`BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md`).
2. WP04 static coherency checks (artefact presence + negative guards).
3. Disposable DB orchestration (WP01 invariants + WP02 tenant-reviewer matrix).
4. Root Jest wiring + full local regression (typecheck, lint, web build, Playwright onboarding).
5. Documentation and register reconciliation.

## 3. Files created or modified

**Created**

| Path                                                    | Purpose                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| `scripts/database/validate-onboarding-wp04.mjs`         | Static WP01–WP03 coherency checks (no DB contact)                |
| `scripts/database/run-onboarding-wp04-verification.mjs` | Local disposable DB orchestrator for WP04                        |
| `scripts/database/onboarding-wp04-disposable-gaps.mjs`  | Disposable DB gap closure (duplicate ref, no-auto, tx integrity) |
| `tests/onboarding-wp04-regression.spec.ts`              | Jest entry invoking WP04 static validator                        |
| `tests/onboarding-wp04-openapi-zod.spec.ts`             | Zod/OpenAPI wiring consistency (static)                          |
| `docs/implementation/BOMI-IMPL-017-WP04.md`             | This handback                                                    |

**Modified**

| Path           | Change                        |
| -------------- | ----------------------------- |
| `package.json` | `test:onboarding-wp04` script |

No database migrations, NestJS API changes, or PWA feature changes in WP04.

## 4. Database, API, frontend and security implications

| Layer        | WP04 impact                                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Database** | No new migrations. Disposable re-verification of proposed `0015`/`015` (WP01) and applied local `0016` enforcement expectations (WP02) via existing throwaway Docker Postgres only.                           |
| **API**      | Static assertion only: no activation/canonical POST routes; workflow integration preserved; service must not INSERT canonical org/location rows.                                                              |
| **Frontend** | Static assertion: six WP03 routes, AppShell nav, onboarding proxy PATCH allow-list.                                                                                                                           |
| **Security** | Re-confirms no `onboarding.*` permissions in validation/SQL; `workflow.submit` / `workflow.approve` in `0016`; append-only and no-self cases exercised in WP02 disposable matrix. RLS/FORCE RLS not weakened. |

## 5. What WP04 verifies (mapped to Stage 1 §9 themes)

| Theme                                | Evidence                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| Concurrency / stale revision         | WP01 disposable + WP02 matrix (A-WP02-02) + WP02 Jest (existing) + static Zod strict |
| Rollback / transaction               | WP01 disposable atomic submit; WP02 `AuthorisedRequestRunner` paths (accepted WP02)  |
| No-self / reviewer grants            | WP01 disposable + WP02 full tenant-reviewer disposable matrix                        |
| No duplicate / no canonical mutation | WP01 disposable canonical count guard + static service scan                          |
| No auto activation                   | Static controller guard + WP02 Jest (accepted)                                       |
| RLS / tenant isolation               | WP01 disposable + WP02 matrix cross-tenant cases                                     |
| Append-only submitted + reviews      | WP01 disposable + WP02 matrix mutation rejection cases                               |
| Audit                                | WP01 disposable audit reuse + WP02 matrix audit row case                             |
| OpenAPI / Zod                        | Static `.strict()` + no invented permissions                                         |
| PWA                                  | Playwright 15-scenario matrix (mock API; contract verification)                      |
| Platform regression                  | Root `pnpm test`, typecheck, lint, web build                                         |

## 6. Local verification results

| Check                                               | Result                                                                                                                            |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:onboarding-wp04`                         | **PASS** — WP01 validate, WP04 validate, WP01 disposable PASS, WP02 tenant-reviewer matrix PASS (3 consecutive orchestrator runs) |
| `pnpm test` (Jest)                                  | **PASS** — 99 passed, 11 skipped (28 suites; includes `onboarding-wp04-regression.spec.ts`)                                       |
| `pnpm typecheck`                                    | **PASS**                                                                                                                          |
| `pnpm lint`                                         | **PASS** (after `no-useless-escape` fix in `validate-onboarding-wp04.mjs`)                                                        |
| `pnpm --filter @bomi/web build`                     | **PASS**                                                                                                                          |
| `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:onboarding` | **PASS** — **15/15** (mock API on 4498; not live Nest/PostgreSQL)                                                                 |
| `git diff --check`                                  | **PASS** (when run with full permissions)                                                                                         |
| Repo-wide `pnpm format:check`                       | **FAIL** — **60 files** pre-existing drift (documented; not mass-formatted)                                                       |

### 6.1 Skipped / not claimed

- Shared, hosted, staging, or production database migration execution.
- Full-stack browser test with live NestJS + disposable PostgreSQL in one Playwright run (optional; WP02 matrix and WP03 mock matrix cover separate layers).
- Closure or waiver of **R9**, **RES-1–8**, **R2/RES-2**, or `authority_limits.enforcement = not_enforced`.
- Package-level IMPL-017 owner acceptance.

### 6.2 Flakiness note

One orchestrator run during parallel local work reported a transient WP01 disposable Docker failure (`Connection terminated unexpectedly`); immediate re-run and three sequential orchestrator runs thereafter **PASS**. Orchestrator now retries disposable steps once and keys pass detection on explicit PASS banners.

## 7. Acceptance criteria (WP04 registered)

| Criterion                                                    | Met                                  |
| ------------------------------------------------------------ | ------------------------------------ |
| WP01–WP03 artefacts coherent and guarded                     | Yes — `validate-onboarding-wp04.mjs` |
| Disposable WP01 invariant suite                              | Yes                                  |
| Disposable WP02 tenant-reviewer matrix                       | Yes                                  |
| No activation / canonical create via onboarding API          | Yes — static + accepted WP02 tests   |
| PWA onboarding regression                                    | Yes — 15/15 Playwright               |
| Platform regression green (modulo documented Prettier drift) | Yes                                  |

## 8. Outstanding residuals and dependencies

Unchanged and **open**:

- **R9 OPEN**
- **RES-1 through RES-8 OPEN**
- **R2 / RES-2**
- `authority_limits.enforcement = not_enforced`
- Hosted/shared DB assurance for onboarding
- Repo-wide Prettier drift (not waived)
- Proposed `0015`/`015` still require independent review and separate execution authorisation before any shared/live apply
- IMPL-017 **package** not owner-accepted

## 9. Recommendation (prior)

Superseded by §10 final evidence reconciliation.

## 10. Final evidence reconciliation (7 December 2026)

**Evidence reconciliation status at time of §10:** `ACCEPTANCE-READY — WP04`. Owner acceptance subsequently recorded in `BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md` (does not alter §10.1–10.5 evidence text).

### 10.1 Criterion-to-evidence matrix

| #   | Criterion                        | Artefact(s)                                                                                | Path                                                                                                                                | Kind                               | Executed in WP04 pass                          | Result               | Satisfies criterion                                                                                                                               |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Concurrency                      | WP01 disposable stale resubmit; WP02 matrix A-WP02-02; WP02 Jest stale→409                 | `onboarding-wp01-disposable-test.mjs`; `onboarding-wp02-tenant-reviewer-disposable-test.mjs`; `onboarding.spec.ts`                  | Disposable DB + unit (mock pool)   | Yes (`pnpm test:onboarding-wp04`, `pnpm test`) | **PASS**             | **VERIFIED**                                                                                                                                      |
| 2   | Transaction integrity / rollback | WP01 atomic submit; WP02 matrix final `ROLLBACK`; WP04 gap rejected self-review no persist | `onboarding-wp01-disposable-test.mjs`; `onboarding-wp02-tenant-reviewer-disposable-test.mjs`; `onboarding-wp04-disposable-gaps.mjs` | Disposable DB                      | Yes                                            | **PASS**             | **VERIFIED** (disposable DB; not Nest `AuthorisedRequestRunner` E2E)                                                                              |
| 3   | No-self review                   | WP01 disposable; WP02 matrix (`self-review rejected`); WP02 Jest                           | Same disposable scripts + `onboarding.spec.ts`                                                                                      | Disposable DB + unit               | Yes                                            | **PASS**             | **VERIFIED**                                                                                                                                      |
| 4   | No duplicate canonical writes    | WP01 aggregate canonical count guard; WP04 gap duplicate resolved reference unique index   | `onboarding-wp01-disposable-test.mjs`; `onboarding-wp04-disposable-gaps.mjs`                                                        | Disposable DB                      | Yes                                            | **PASS**             | **VERIFIED** (reference duplicate at DB; not full org/location create path)                                                                       |
| 5   | No automatic activation          | WP04 gap post-submit status; WP02 Jest submit SQL guard; static controller scan            | `onboarding-wp04-disposable-gaps.mjs`; `onboarding.spec.ts`; `validate-onboarding-wp04.mjs`                                         | Disposable DB + unit + static      | Yes                                            | **PASS**             | **VERIFIED**                                                                                                                                      |
| 6   | RLS enforcement                  | WP01 tenant isolation; WP02 cross-tenant / grant matrix                                    | WP01/WP02 disposable scripts                                                                                                        | Disposable DB (`bomi_app`, RLS on) | Yes                                            | **PASS**             | **VERIFIED** (local throwaway; not hosted)                                                                                                        |
| 7   | Append-only history              | WP01 submitted revision mutate/delete; WP02 matrix review/revision mutation rejects        | WP01/WP02 disposable                                                                                                                | Disposable DB                      | Yes                                            | **PASS**             | **VERIFIED**                                                                                                                                      |
| 8   | Audit behaviour                  | WP01 onboarding audit rows; WP02 `valid review creates expected audit record`              | WP01/WP02 disposable                                                                                                                | Disposable DB                      | Yes                                            | **PASS**             | **VERIFIED** (successful review audit; rejected ops not required to audit)                                                                        |
| 9   | OpenAPI / Zod consistency        | Zod strict unit tests; controller wiring spec; WP04 static validator                       | `packages/validation/src/onboarding.spec.ts`; `tests/onboarding-wp04-openapi-zod.spec.ts`; `validate-onboarding-wp04.mjs`           | Unit + static                      | Yes (`pnpm test`)                              | **PASS**             | **VERIFIED** for platform pattern (Zod enforces; `@ApiTags` + shared exports). **Not claimed:** generated Swagger request-body schemas per field. |
| 10  | PWA verification                 | Playwright 15-scenario matrix                                                              | `apps/web/tests/onboarding-pwa.spec.ts`                                                                                             | Browser (mock API :4498)           | Yes                                            | **15/15 PASS**       | **VERIFIED** (contracts/proxy/UI; not live Nest+PG browser stack)                                                                                 |
| 11  | Existing platform regression     | Root Jest, typecheck, lint, web build, WP04 orchestrator                                   | `package.json` scripts; WP04 orchestrator                                                                                           | Mixed                              | Yes                                            | **PASS** (see §10.3) | **VERIFIED** modulo documented repo-wide Prettier **FAIL**                                                                                        |

**Classification key used:** `VERIFIED` = appropriate-level proof executed and passed; static-only results are not counted as DB/runtime proof.

### 10.2 Gaps found and closed (verification-only)

| Gap                                                                                   | Closure                                                                                     |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Duplicate resolved reference enforced at runtime, not only aggregate canonical counts | Added `onboarding-wp04-disposable-gaps.mjs` (unique index rejection, count=1)               |
| Submit → not activated/approved without explicit transition                           | Same script (`ok submit leaves session not activated/approved`)                             |
| Rejected self-review must not persist rows                                            | Same script (separate client; count unchanged)                                              |
| OpenAPI/Zod wiring not meaningfully compared                                          | Added `tests/onboarding-wp04-openapi-zod.spec.ts` + extended `validate-onboarding-wp04.mjs` |
| Orchestrator WP01 disposable intermittent flake                                       | Retain single retry; document transient Docker failure in one combined run                  |

No product code, migrations, or WP01–WP03 behaviour changes.

### 10.3 Exact execution results (reconciliation pass)

| Command                                             | Result                                                                                                                                                                                               |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:onboarding-wp04`                         | **PASS** (5 steps: WP01 validate, WP04 validate, WP01 disposable, WP02 matrix, WP04 gaps). One earlier combined run reported **FAIL WP01 disposable** (transient Docker); immediate re-run **PASS**. |
| `pnpm test`                                         | **100 passed**, 11 skipped, 2 suites skipped (31 total)                                                                                                                                              |
| WP01 disposable (orchestrated)                      | **DISPOSABLE LOCAL: PASS**                                                                                                                                                                           |
| WP02 tenant-reviewer matrix                         | **ACCEPTANCE-READY tenant-reviewer disposable matrix PASS**                                                                                                                                          |
| WP04 disposable gaps                                | **WP04 DISPOSABLE GAPS: PASS**                                                                                                                                                                       |
| `pnpm typecheck`                                    | **PASS**                                                                                                                                                                                             |
| `pnpm lint`                                         | **PASS**                                                                                                                                                                                             |
| `pnpm --filter @bomi/web build`                     | **PASS**                                                                                                                                                                                             |
| `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:onboarding` | **15/15 PASS** (~3.0m)                                                                                                                                                                               |
| `git diff --check`                                  | **PASS**                                                                                                                                                                                             |
| Prettier — WP04 changed files                       | **PASS** (after targeted `--write` on 3 files)                                                                                                                                                       |
| `pnpm format:check` (repo-wide)                     | **FAIL** — pre-existing drift (~60 files); **not** mass-formatted or represented as pass                                                                                                             |

### 10.4 Disposable database setup (WP04 orchestrator)

| Step            | Container              | Port  | Migrations applied                                   | Role                       |
| --------------- | ---------------------- | ----- | ---------------------------------------------------- | -------------------------- |
| WP01 disposable | `bomi-wp01-disposable` | 54339 | Baseline `0001`–`0014` + RLS + `0015`/`015` proposed | WP01 invariant matrix      |
| WP02 matrix     | `bomi-wp02-reviewer`   | 54342 | Baseline + `0015`/`015` + `0016` (local enforcement) | Tenant/reviewer/RLS matrix |
| WP04 gaps       | `bomi-wp04-gaps`       | 54343 | Baseline + `0015`/`015`                              | Gap closure only           |

All: **local Docker Postgres 16-alpine**; destroyed after each script. **No shared/live/hosted execution.**

### 10.5 Remaining limitations and residuals

- Mock API Playwright ≠ live NestJS + PostgreSQL in one browser session.
- OpenAPI documents onboarding under `@ApiTags("onboarding")`; request bodies are enforced by **Zod**, not duplicated in Swagger decorators (platform convention).
- WP01 disposable Docker can flake under parallel load (retry + re-run documented).
- **R9 OPEN**, **RES-1–8 OPEN**, **R2/RES-2**; `authority_limits.enforcement = not_enforced`; hosted assurance outstanding; repo-wide Prettier drift open.

### 10.6 Final acceptance-readiness recommendation

**`ACCEPTANCE-READY — WP04`**

All eleven registered WP04 criteria have **VERIFIED** passing evidence at the appropriate level for this verification-only work package, with explicit distinction between static, unit, disposable-database, and mock-browser proof. Residuals and formatting limitations are documented and not waived.

## 11. Status appendix (does not replace §10 evidence)

**BOMI-IMPL-017 WP04:** **OWNER-ACCEPTED** as of 7 December 2026 — `BOMI-IMPL-017-WP04-OWNER-ACCEPTANCE-001.md`. Package **BOMI-IMPL-017** remains **not owner-accepted as a whole** pending explicit package closure decision. R9, RES-1–8, R2/RES-2, and `authority_limits.enforcement = not_enforced` remain open.
