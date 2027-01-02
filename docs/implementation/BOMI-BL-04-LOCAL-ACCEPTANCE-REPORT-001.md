# BOMI — BL-04 Local Implementation, Acceptance Report & Production-Release Gate

**Document ID:** `BOMI-BL-04-LOCAL-ACCEPTANCE-REPORT-001`  
**Date (UTC):** 2027-01-02  
**Programme:** Company Identity, Business Activities and Lifecycle — BL-04  
**Mandate:** `BOMI-BL-04-IMPLEMENTATION-AND-ACCEPTANCE-MANDATE-001.md`  
**Accepted Inputs:** BL-01, BL-02, BL-03, CI-03, MB-WP09, MB-WP11 (production accepted/closed; not reopened)  
**Accepted Production Baseline:** commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72`, migrations through `0098`, Render `dep-dcs50j3ncjis73cdldt0`, Vercel `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`  
**BL-04 Local Status:** **LOCAL ACCEPTANCE PASSED — G1–G8 PASS**, pending owner acceptance and a separate production-release decision. **No hosted database change, migration, or deployment was performed.**

---

## 1. Outcome

BL-04 proves the accepted Company Identity and Business Lifecycle capabilities work as one integrated system across:

- **Model A:** one tenant with two legal entities and two active businesses — an F&B business under a newly created legal entity and a Construction business under an existing legal entity.
- **Model B:** an independent tenant provisioned by `provision-independent`, with bootstrap grants for the initiating owner (`access.manage_grants`, `workflow.read`, `workflow.submit`; never `workflow.approve`) and an activated independent hospitality business.
- Tenant/business switching, stale/unavailable operating-business handling, and scoped organisation/legal-entity/business profile management.
- CI-03 activity management/grant enforcement, business and tenant lifecycle transitions, sibling continuity, public storefront/recruitment gating, authority/isolation/RLS, audit integrity, and recruitment/workforce/workflow/commerce integration.

No product integration defect was evidenced. No application/runtime code, migration, permission catalogue, schema, or deployment configuration was changed.

---

## 2. BL-04 Test Assets

| File | Purpose |
|---|---|
| `scripts/database/bl-04-disposable-schema.mjs` | Dedicated BL-04 disposable schema bundle (reuses accepted schema through `0098`; no new migration). |
| `scripts/database/run-bl-04-e2e.mjs` | Local Docker disposable PostgreSQL runner (`postgres:16-alpine` / `postgres:17-alpine`), schema apply, `bomi_login` setup, Jest invocation. |
| `apps/server/test/bl-04-company-identity-lifecycle-e2e-http-database.spec.ts` | Integrated 8-test NestJS HTTP + PostgreSQL + direct RLS/DB acceptance suite covering G1–G6, plus combined regression evidence for G7–G8. |
| `package.json` | Exposes `test:business-lifecycle-e2e`. |

The test uses only local/disposable PostgreSQL containers (`127.0.0.1:54344` for PG16, `127.0.0.1:54345` for PG17). No hosted database, provider, payment, or deployment endpoint is contacted.

---

## 3. Acceptance Gates G1–G8

| Gate | Acceptance Requirement | BL-04 / Regression Evidence | Result |
|---|---|---|---|
| **G1 — Model A/B onboarding** | Model A new/existing legal entity and Model B independent tenant provisioning activate end to end with explicit activities and correct bootstrap grants. | BL-04 G1.1 (new LE, F&B, explicit activity, idempotent activation), G1.2 (existing LE, Construction, two legal entities), G1.3 (Model B provisioning/idempotency/bootstrap grants, no `workflow.approve`, independent hospitality activation). `pnpm test:bl-01-02` 13/13 PASS. | **PASS** |
| **G2 — Switching & profiles** | Tenant/business switching, stale/unavailable context handling, and tenant/legal-entity/business profile edit + immutability + scoped authority pass. | BL-04 G2: operating contexts across A1/A2 and Model B, tenant discovery, missing/cross-tenant context denial, tenant/LE/business PATCH, immutable/invalid field rejection, sibling/LE/tenant/ordinary/cross-tenant/context-mismatch denials, profile history. `pnpm test:bl-01-02` 13/13 PASS. | **PASS** |
| **G3 — Lifecycle & siblings** | Business suspend/reactivate/terminal archive, tenant suspend/recovery, last-active warning, non-destructive state, sibling continuity and public/worker gating pass. | BL-04 G3.1/G3.2: business preview/transition/idempotent repeat/terminal archive; sibling A2 stays operational while A1 suspended then reactivated; storefront/recruitment unavailable and restored; tenant suspend/authenticated recovery with Model B remaining operational; tenant discovery/session states; Model B independent suspend/recovery; public paths return `404 storefront_unavailable`. Worker lifecycle gating verified by `pnpm test:bl-03` 9/9 PASS (notification/AI workers do not claim suspended/archived/suspended-tenant work). | **PASS** |
| **G4 — Security & isolation** | Tenant-root-only authority, business-scope/ordinary/cross-tenant/revoked-grant denial, RLS/FORCE RLS, idempotency/locking pass. | BL-04 G4: lifecycle authority matrix; cross-tenant `403 tenant_not_authorised`, `404 business_not_found`, `403 operating_business_not_authorised`; revoked business grant immediate loss (context and profile denial; empty operating contexts); direct `bomi_app` status mutation `42501`; cross-tenant row visibility `0`; 11 operational tables FORCE RLS; tenant idempotency. `pnpm test:isolation` PASS; `pnpm test:bl-03` 9/9 PASS. | **PASS** |
| **G5 — Audit integrity** | Profile, activity, business-lifecycle and tenant-lifecycle audit rows contain actor, previous/next state, changed fields/reason and survive idempotent repeats without duplication. | BL-04 G4/G5 audit assertions: tenant/LE/business profile `changed_fields` + `previous_values` + actor; CI-03 withdrawal audit `previous_status=active → withdrawn`; business lifecycle transitions actor + `previous_status/status` with idempotent repeat producing no duplicate audit row; host and Model B tenant lifecycle suspend/reactivate audit rows with actor attribution; tenant-isolated audit counts. `pnpm test:bl-03` 9/9 PASS. | **PASS** |
| **G6 — Cross-module** | Recruitment, workforce, workflow and commerce operations/scoping remain correct across multiple businesses and lifecycle states. | BL-04 G6: business-scope grant appointment + grant assignment; CI-03 Construction withdrawal/repeat/idempotency/preserved grants/ineligibility denial/reactivation; workforce departments/member/employment across A1/A2 with operating-business scoping; workflow task submit/decision (self-approval denial, independent approval idempotency) and task list scoping; recruitment opening creation/publication, signed public opening/application ingestion, operator application listing scoped to A1 and denied on A2; signed public storefront catalogue/product/policies/site-content; all public surfaces gated by lifecycle in G3. | **PASS** |
| **G7 — Regression** | BL-01/02, BL-03, CI-03, MB-WP09/WP11, storefront, recruitment, onboarding WP04 and isolation suites pass. | §4 regression table: all listed commands PASS. | **PASS** |
| **G8 — Quality & evidence** | Typecheck, lint, unit tests, server/web builds pass; BL-04 local acceptance report documents G1–G8 and exact package tests. | §4 quality table: typecheck, `db:validate`, lint (0 errors; 1 pre-existing warning), unit tests, server build, web build and multi-business PWA Playwright PASS. | **PASS** |

---

## 4. Commands & Observed Results

### 4.1 BL-04 Integrated Suite (PG16 and PG17)

| Command | Environment | Observed Result |
|---|---|---|
| `pnpm test:business-lifecycle-e2e` | PostgreSQL **16.16** (`postgres:16-alpine`), disposable local container | **PASS** — 1 suite / **8 tests** |
| `BOMI_BL04_PG_VERSION=17 pnpm test:business-lifecycle-e2e` | PostgreSQL **17.12** (`postgres:17-alpine`), disposable local container | **PASS** — 1 suite / **8 tests** |

### 4.2 Required Regressions

| Command | Observed Result |
|---|---|
| `pnpm test:bl-01-02` | **PASS** — 1 suite / 13 tests |
| `pnpm test:bl-03` | **PASS** — 1 suite / 9 tests |
| `pnpm test:ci-03` | **PASS** — 1 suite / 11 tests |
| `pnpm test:multi-business-tranche2` | **PASS** — 2 suites / 18 tests (final clean rerun; an earlier run executed concurrently with other disposable suites hit Jest's default 5 s test timeout under container contention and passed cleanly when rerun alone) |
| `pnpm test:multi-business-tranche3` | **PASS** — 8 suites / 69 tests |
| `pnpm test:storefront-disposable` | **PASS** — 149/149 SQL checks; 5/5 Jest suites, 30/30 tests |
| Recruitment disposable HTTP (`node scripts/database/recruitment-63838-disposable-test.mjs` on fresh disposable PG16 on port `54329`) | **PASS** — 1 suite / 7 tests |
| `pnpm test:onboarding-wp04` | **PASS** — WP01 structural validate, WP04 structural validate, WP01 disposable DB, WP02 tenant-reviewer disposable DB, WP04 disposable gap closure |
| `pnpm test:isolation` | **PASS** — `session lifecycle: passed`; `tenant isolation: passed` |
| `PLAYWRIGHT_CHROME=chrome pnpm test:multi-business-pwa` | **PASS** — 2/2 Playwright tests (business switcher + inventory scoping; mobile switcher usability). Uses locally installed Google Chrome because the bundled Playwright Chromium binary is not installed. |

### 4.3 G8 Quality, Unit Tests & Builds

| Command | Observed Result |
|---|---|
| `pnpm typecheck` | **PASS** — all workspace projects (including `@bomi/database` Prisma schema validate) |
| `pnpm db:validate` | **PASS** — Prisma schema valid |
| `pnpm lint` | **PASS** — 0 errors; 1 pre-existing warning in unchanged `apps/web/src/components/storefront/template/StorefrontImage.tsx` |
| `pnpm test` | **PASS** — 148 passed suites / 683 passed tests; 35 suites skipped (226 tests skipped); 183 suites / 909 tests total |
| `pnpm --filter @bomi/server... build` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** — Next.js 15.5.29 production build (including `/management/organisation`) |

---

## 5. Defects, Harness Adjustments & Boundaries

- **Product defects found:** None. No application code, runtime access-control logic, migration, or permission catalogue change was required.
- **New BL-04 files:** `scripts/database/bl-04-disposable-schema.mjs`, `scripts/database/run-bl-04-e2e.mjs`, `apps/server/test/bl-04-company-identity-lifecycle-e2e-http-database.spec.ts`, this report, and register updates. `package.json` exposes `test:business-lifecycle-e2e`.
- **No migration:** Latest Company Identity / Business Lifecycle migration remains `0098` (`0098_bl_03_business_and_tenant_lifecycle.sql`). No BL-04 migration file was created. Unrelated local App Hub migration work (`0099` prepared local only) is untouched and not part of BL-04.
- **No production/hosted/deployment action:** No hosted database connection/mutation, no migration application, no Render/Vercel deployment, no provider/payment call, no credential or permission change, and no push of BL-04 changes.
- **Unrelated paths untouched:** `DSams Oven & Table/` and `zList/` were not edited.
- **Accepted baselines preserved:** BL-01, BL-02, BL-03, CI-03, MB-WP09 and MB-WP11 implementations were not reopened or redesigned.

---

## 6. Gate Decision

**BL-04 local acceptance: PASSED (G1–G8)**.  
**Owner acceptance of BL-04 local completion:** pending.  
**Production verification/release:** **NOT AUTHORISED by this report**; requires a separate owner release decision. On that approval, the expected production gate remains non-destructive verification against the accepted production baseline (migrations through `0098`, no BL-04 migration) without mutating D Sams/Acme or `zList/`.
