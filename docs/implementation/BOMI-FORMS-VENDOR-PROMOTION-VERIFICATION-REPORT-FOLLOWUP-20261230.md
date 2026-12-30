# Forms Slice 4 + Vendor Promotion verification (follow-up)

## Evidence retention

| Artifact | Role |
|----------|------|
| `BOMI-FORMS-VENDOR-PROMOTION-VERIFICATION-RESULTS-INITIAL-20261230T103229Z.json` | Immutable snapshot of first failed gate |
| `BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS-INITIAL-20261230T103229Z.json` | Slice 4 JSON at first fail |
| `BOMI-FORMS-VENDOR-PROMOTION-VERIFICATION-RUN.log` | Original combined run log (~09:47–10:32Z) |
| `BOMI-SLICE4-CANONICAL-HTTP-INVESTIGATION-20261230.log` | Isolated canonical Jest investigation |
| `BOMI-FORMS-VENDOR-PROMOTION-PLAYWRIGHT-INDEPENDENT-20261230-RUN6.log` | Independent vendor Playwright **9/9** |
| `BOMI-FORMS-SLICE4-VERIFICATION-RUN-FOLLOWUP-20261230.log` | Full gate follow-up run |
| `frontend-screenshots/forms-vendor-promotion/*.png` | 18 PNGs after successful runs (17 from initial partial run preserved) |

Mutable rolling summaries: `BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json`, `BOMI-FORMS-VENDOR-PROMOTION-VERIFICATION-RESULTS.json`.

---

## Run 1 — `slice4_verification_fail` (2026-12-30T10:32:29Z)

| Component | Exit | Notes |
|-----------|------|-------|
| Disposable Slice 4 SQL | 0 | Pass |
| Canonical posting HTTP (`forms-canonical-posting-http-database.spec.ts`) | **1** | Not marked executed |
| Vendor promotion HTTP (10 tests) | 0 | Pass |
| Regression Jest | 0 | Pass |
| Slice 4 Playwright | 0 (`slice4ExitCode`) | Pass |
| Vendor promotion Playwright | **1** | **7/9** — desktop + tablet per-line helper |

### Root causes (run 1)

1. **Canonical posting HTTP — test harness (not app regression)**  
   Isolated replay on disposable Postgres (`BOMI-SLICE4-CANONICAL-HTTP-INVESTIGATION-20261230.log`):
   - Failing case: `runs multi-line PO create → save → submit → approve (posting fails) → retry → procurement + GRN`
   - Failure: Jest **default 5000 ms timeout** exceeded (suite runtime ~39s; multi-line flow exceeds 5s per test).
   - Reproduced on fresh disposable DB; application responses were 200 (approve, post-canonical). Aligns with Gate B behaviour; no posting logic change required.

2. **Vendor Playwright — test harness (responsive DOM)**  
   `getByText(...).first()` / invalid `.locator("visible=true")` matched **hidden duplicate** vendor-helper nodes (desktop `sm:block` table + `sm:hidden` card layouts).

---

## Corrections applied

### Canonical posting HTTP

- `apps/server/test/forms-canonical-posting-http-database.spec.ts`: `jest.setTimeout(120_000)` on the disposable HTTP describe block.

**Classification:** test-harness timing fix only.

### Vendor promotion Playwright

- `apps/web/tests/forms-vendor-promotion-integrated.spec.ts`:
  - Promotion flow: named confirmation checkbox; `waitForResponse` on `promote-procurement-supplier`; visible `Registered supplier`.
  - Vendor selects: `.filter({ visible: true })` on labels/comboboxes.
  - Per-line helper: scope to **layout-specific** host — `div.hidden.sm:block table tbody tr` (desktop/tablet) vs `div.sm:hidden` card (mobile); assert helper + `Vendor name` inside that host only.

**Classification:** test-harness selectors/timing; no weakening of user-visible assertions.

### Auxiliary script (investigation only)

- `scripts/database/run-forms-vendor-promotion-playwright-only.mjs` — mirrors harness seed order (canonical Jest → vendor Jest → grants → Playwright) for independent 9-scenario runs.

---

## Independent vendor Playwright (post-fix)

- **Command:** `node scripts/database/run-forms-vendor-promotion-playwright-only.mjs`
- **Result:** `vendor_promotion_playwright_ok` — **9 passed** (~2.3m)
- **Log:** `BOMI-FORMS-VENDOR-PROMOTION-PLAYWRIGHT-INDEPENDENT-20261230-RUN6.log`

---

## Run 2 — `slice4_verification_ok` (2026-12-30T11:32:14Z)

**Command:** `pnpm test:forms-slice4-verification`  
**Duration:** ~321s  
**Log:** `BOMI-FORMS-SLICE4-VERIFICATION-RUN-FOLLOWUP-20261230.log`  
**JSON:** `BOMI-FORMS-SLICE-4-VERIFICATION-RESULTS.json`

| Component | Exit | Executed |
|-----------|------|----------|
| Canonical posting HTTP | 0 | yes |
| Vendor promotion HTTP | 0 | yes |
| Disposable Slice 4 SQL | 0 | yes |
| Regression Jest | 0 | yes |
| Slice 4 Playwright (3 projects) | 0 (`slice4ExitCode` 0) | yes |
| Vendor promotion Playwright (3 projects × 3 tests) | 0 | yes |
| `@bomi/validation` build | 0 | (in Playwright preamble) |
| `@bomi/server` build | 0 | (in Playwright preamble) |

**Event:** `slice4_verification_ok` — all required component exit codes zero.

**Screenshots:** `docs/implementation/frontend-screenshots/forms-vendor-promotion/` (18 files, desktop/tablet/mobile × 6 scenarios).

---

## Limitations / out of scope

- **Hosted migration 0087:** not applied (owner approval required).
- **`pnpm test:forms-scope-daily`:** still fails on draft purchase-date serial vs `enforce_daily_expense_lock` (pre-existing; not introduced by 0087).
- **Git push / deploy:** not performed.
- **`DSams Oven & Table/` / `zList/`:** untouched.

---

## Acceptance statement

With run 2 complete, **Forms Slice 4 combined verification gate passes** (`slice4_verification_ok`), including vendor promotion HTTP/database integration and Playwright coverage. Run 1 failures were **test-harness** issues (Jest timeout, responsive DOM locators), not application regressions in canonical posting or vendor promotion.