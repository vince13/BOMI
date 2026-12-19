# BOMI frontend test evidence register

**Programme:** Frontend Quality (WP06)  
**Pilot baseline (preserved, do not weaken):** G1 11/11, pilot HTTP 7/7, hosted UAT 9/9 + 5/5, Jest 444 — see `BOMI-PILOT-OWNER-FINAL-ACCEPTANCE-RECORD-001.md`

---

## Programme verification (19 Dec 2026)

| Check | Result | Notes |
|-------|--------|-------|
| `pnpm --filter @bomi/web typecheck` | PASS | After dashboard + `PageHeader` change |
| Dashboard visual | Pending | Owner/agent desktop + mobile capture next pass |
| Playwright regression | Not rerun | Scheduled after shell pass |

## Management workspace tranche 2 (19 Dec 2026)

| Check | Result | Notes |
|-------|--------|-------|
| Disposable migration 0051 | PASS | `management-tranche2-disposable-verify.mjs` |
| Disposable HTTP workforce | PASS | `run-core-api-isolation.mjs` (+ tranche2 spec) with 0051+0052 |
| Jest (repo root) | **448** passed / 89 skipped | Includes `api-form-validation.spec.ts`, `format-display-time.spec.ts` |
| `pnpm typecheck` | PASS | All workspace packages |
| `@bomi/web` / `@bomi/server` build | PASS | |
| Management visual capture | Not run | Requires `BOMI_SCREENSHOT_*` or `.local/browser-test-creds.json` |
| MW-T2-D1 audit security disposable | PASS | `management-tranche2-audit-security-disposable-test.mjs` |
| `pnpm test` (post-remediation) | 448 pass / 92 skip | 104 suites run, **18 skipped** (no DB/env) |
| Disposable HTTP (core + MW-T2 + whitelist) | **18 tests PASS** | `run-core-api-isolation.mjs` |
| `management-tranche2-audit-security-disposable-test.mjs` | PASS | Whitelist, grant-trigger audit, commerce unchanged |
| `pnpm test:isolation` | **Not run** | Full tenant matrix deferred (time); core disposable isolation executed |
| Browser management/Evidence | **Not run** | Creds file present; local web `:3100` down during readiness pass — see `BOMI-MW-T2-HOSTED-ROLLOUT-READINESS-001.md` checklist |
| MW-T2 disposable re-verify (0051) | PASS | 19 Dec hosted readiness pass |
| MW-T2 hosted apply + smoke | PASS | Backup + txn migrations + Render `dep-dcjbc4bl550s73c9r550`; smoke 9/9 |
| Admin grant audit on hosted | Historical row present | Latest `insert` / `access_permission_grants` 2025-12-13 (not re-created in smoke) |

---

## Prior visual baselines (reference)

| Set | Path |
|-----|------|
| Workstream C tranche-2 | `docs/implementation/frontend-screenshots/tranche-2/` |
| INV-OPS pilot | `docs/implementation/frontend-screenshots/inv-ops-01/` |
| Hosted pilot UAT | `docs/implementation/frontend-screenshots/hosted-pilot-uat/` |
| Storefront studio | `apps/web/scripts/capture-storefront-screenshots.mjs` |

**End of register.**