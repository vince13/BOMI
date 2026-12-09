# BOMI — Workstream C closure report (final)

**Date:** 9 December 2026  
**Recommendation:** **WORKSTREAM C CLOSED** for mandatory C scope, production gates G-C4/G-C5, and production customer regression — subject to documented programme residuals (R9, RES-1–8, Prettier drift) and one optional mock-only evidence download flake noted below.

**Owner programme decision (9 December 2026):** Workstream C **accepted as closed**; residuals listed in this report and the closure mandate remain independently tracked. Workstream D (`P11-FB-OPS-UI`) is authorised to proceed without reopening C.

---

## Deployment SHAs

| Target | Live commit | URL |
| ------ | ----------- | --- |
| **Git `origin/main`** | `dba221d95fc7c87486b0ce247e90c63d2966f37a` | — |
| **Render API** | `dba221d` (deploy `dep-dccjsjrm8hqs73dccmkg`, status **live**) | https://bomi-gtxf.onrender.com |
| **Vercel PWA** | Git-integrated auto-deploy from `main` (functional verification on https://bomi-murex.vercel.app) | https://bomi-murex.vercel.app |

Feature implementation commit: `3d75ae3` (C-PKG-06, BL-05/08). Test/smoke commit: `dba221d`.

---

## Implemented (preserved)

C-PKG-01 through C-PKG-06, BL-05 (`?q=` + `RemoteEntityPicker`), BL-08 (`SearchPick` + workflow forms), BL-09 (operational form/search/loading improvements). Reports: `BOMI-WORKSTREAM-C-PKG-06-IMPLEMENTATION-REPORT-001.md` and prior C-PKG reports.

---

## G-C4 — hosted permission proof (executed)

**Script:** `scripts/database/hosted-operational-grants-finance-procurement.mjs`  
**Result:** `hosted_operational_grants_ok`

| Check | Result |
| ----- | ------ |
| SQL postflight | `ok: true`, `foundCount: 12`, `missing: []` |
| API postflight | `ok: true`, `foundCount: 12`, `missing: []` |
| `authorizationProof` | All 12 expected codes at business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab` |

**Live write smoke:** `scripts/hosted/g-c4-production-write-smoke.mjs` → `g_c4_write_smoke_ok` (supplier **201**, ledger accounts **201**, balanced journal **201**).

---

## G-C5 — production browser verification (executed)

**Command:** `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:workstream-c-production`  
**Environment:** https://bomi-murex.vercel.app (customer credentials from local `.env.local`, not committed).  
**Result:** **12 passed**, **1 skipped** (unprovisioned user env optional).

Covers: login/session, tenant discovery, workflow, onboarding, procurement (incl. remote `?q=` picker), finance, evidence, **reporting**, **finance reconciliation**.

Artifacts: `apps/web/playwright-report-production/` (HTML report).

---

## Test evidence classification

| Class | Suites | Result |
| ----- | ------ | ------ |
| **1. Unit** | Jest `health`, `core-api.spec`, onboarding-wp04 static | **5 PASS** |
| **2. Mock API browser** | operational **3/3**, domain-write **2/2**, reporting **2/2**, customer-auth production **4/4** + journeys **8/8** | **PASS** |
| **3. Disposable PostgreSQL** | `pnpm test:c-pkg-06-disposable` (C-UX-04 + C-PKG-06 + BL-05) | **9/9 PASS** |
| **4. HTTP + PostgreSQL integration** | Same disposable suites (Nest `supertest` + real PG) | **9/9 PASS** |
| **5. Production browser** | `workstream-c-production` | **12 PASS** |
| **G-C4 verifier tests** | `pnpm test:g-c4-postflight` | **4/4 PASS** |
| **OpenAPI/Zod (WP04 static)** | `validate-onboarding-wp04.mjs` | **PASS** |
| **Build / typecheck** | `pnpm typecheck`, `pnpm build` | **PASS** |

**Mock evidence download** (`test:e2e:evidence`): download button may remain in “Downloading…” in headless Chrome (blob + anchor); **production** `/evidence` journey **PASS**es. Mock suite retained; optional follow-up for Playwright download handler — **not** a production blocker.

**Lint:** repo-wide ESLint reports **9 pre-existing** issues outside C diff. **Prettier:** `format:check` reports **272** pre-existing files (documented programme drift, not waived).

---

## BL-05 / BL-08 / BL-09 status

| ID | Status |
| -- | ------ |
| **BL-05** | **CLOSED** — API `?q=`, proxy query string, remote pickers, disposable spec PASS, production procurement search PASS |
| **BL-08** | **CLOSED** — `SearchPick`, workflow action forms, operational mock PASS |
| **BL-09** | **CLOSED** — validation/loading/duplicate-submit patterns on ApiForm/JournalForm/remote pickers; production forms usable |

---

## Read-only reporting / reconciliation

- Disposable tests: `c-pkg-06-reporting-http-database.spec.ts` (**403** on cross-scope).
- Production: `/reporting` and `/finance/reconciliation` load with authorised customer session.
- No write endpoints under `/operational/reporting`.

---

## Deferred / not closed (unchanged)

R9, RES-1–8, `authority_limits.enforcement = not_enforced`, P1-001, P1-003, Workstream D (`P11-FB-OPS-UI`), D Sams configuration, unrelated R2 lifecycle RES-2 follow-ups.

---

## Workstream D entry

**Workstream C is closed.** Next authorised implementation pointer: **`P11-FB-OPS-UI`** (Food & Beverage ops UI), per consolidated execution plan — **do not** embed D Sams-specific config in reusable modules.