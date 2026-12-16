# BOMI Storefront Commerce — defect 001: missing storefront returns HTTP 200 instead of 404

**Defect ID:** `SC-DEF-001`
**Date recorded:** 16 December 2026
**Package affected:** Storefront Commerce public template routing (SC-INT-PRE-01 adjacent, but **not** an SC-INT-PRE-01 acceptance failure)
**Status:** **OPEN — SEPARATELY TRACKED DEFECT; NOT ACCEPTED OR CLOSED; REQUIRED TO BE RESOLVED BEFORE ANY PRODUCTION-READY DECLARATION**
**Owner command:** Create a separate tracked defect for the missing storefront HTTP 200 issue; do not reopen SC-INT-PRE-01 for it; no unrelated routing changes.
**Severity:** Medium (HTTP/SEO/caching correctness; customer not-found UX renders correctly; production-readiness blocker for public storefront routing semantics)

---

## 1. Description and observed evidence

When a customer requests a missing or unpublished storefront slug under `/store/[slug]`, the route renders the genuine route-specific “Storefront not found.” UI, but the HTTP response status is **200** instead of **404**.

- Hosted staging browser verification (`2026-12-15`, final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`): missing slug request returned **HTTP 200** with `found: true` for the not-found state (`.local/evidence/sc-int-pre-01-hosted-browser-20261215.json`, result 1).
- Existing published storefront (`/store/staging-smoke-mxnoso8g`) returned HTTP 200 and rendered correctly (same evidence set; media/delivery/browser checks 13/13, 7/7, 17/17).
- Local implementation assessment originally recorded the behaviour as a known limitation without changing the root loading boundary (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-IMPLEMENTATION-001.md` §1 item 7 and §3.4).

## 2. Root cause

`apps/web/src/app/loading.tsx` is a root-level Next.js App Router `loading.tsx` file. It wraps all routes in a streaming Suspense boundary. The public storefront page (`apps/web/src/app/store/[slug]/page.tsx`) performs an async storefront load and then calls `notFound()` when the upstream reports not-found/unpublished. By the time `notFound()` executes, the root streaming boundary has already committed the HTTP **200** response shell; Next.js renders `apps/web/src/app/store/[slug]/not-found.tsx` inside that already-committed 200 streaming response. The route-specific not-found component itself works; the defect is HTTP status/streaming-boundary timing.

The existing resilience E2E test documents and tolerates this (`apps/web/tests/storefront-public-resilience.spec.ts`, around line 230: `expect([200, 404]).toContain(response?.status())`), so it would not catch a regression either way after correction.

## 3. Required resolution and acceptance criteria

The defect is open until **all** of the following are satisfied:

1. **Missing storefront returns HTTP 404.** A non-existent storefront slug (and an unpublished/not-found storefront projected by the upstream as `not_found`) returns HTTP status **404** while still rendering the intended not-found experience.
2. **Existing storefront returns HTTP 200.** A valid published storefront returns HTTP status **200** with its catalogue/product/checkout content intact; `/store/demo` and other sample surfaces continue to return 200 as applicable.
3. **Not-found UX intact.** `apps/web/src/app/store/[slug]/not-found.tsx` (heading “Storefront not found.”, explanatory copy, links to `/store/demo` and `/storefront`) renders correctly for the missing slug and preserves accessibility and existing styling.
4. **No loading/error/valid rendering regression.** Removing or relocating the root loading boundary must not regress loading shells, error states, or valid rendering for affected public routes (`/store/*`, `/store/demo`, `/storefront-studio`, auth routes such as `/login`/`/register`, and public form routes) or the authenticated workspace (which already has its own `(app)/loading.tsx`). Root/route-group loading and error boundaries must remain intentional and verified.
5. **Automated integration/E2E tests cover both cases.**
   - Missing storefront case asserts strict **HTTP 404** and presence of not-found UI.
   - Existing storefront case asserts **HTTP 200** and valid storefront rendering (and valid loading/error/UI states as applicable).
   - Update the existing resilience test that currently accepts `[200, 404]` to assert the strict contract, and add/adjust coverage so a future regression to a streaming 200 fails the test.
   - Browser tests must confirm no horizontal overflow/UX regression on the existing storefront at representative viewports (390/768/1280 px) and that no API/secret exposure or behavioural change is introduced.
6. **Root cause and correction documented.** Record the chosen boundary correction, tests run, exact results, and any residual trade-offs (e.g., route-group loading placements) in a defect-closure/implementation note and reconcile the acceptance/register/evidence records when fixed under separate authorisation.

## 4. Scope boundary (strict)

- **In scope:** the public storefront not-found HTTP status / root streaming-boundary issue and the minimal loading-boundary relocation needed to correct it, plus its tests and documentation.
- **Out of scope / do not change:** unrelated routing, middleware rewrites, API contracts, commerce/migration SQL, media/delivery/order behaviour, authentication flows, D Sams, or accepted package scope. Do not use a middleware slug pre-check as a substitute for proper route-level status handling; it duplicates template slug/session semantics and does not cover upstream not-found responses (per SC-INT-PRE-01 §3.4 assessment).
- **Relationship to SC-INT-PRE-01:** this defect is separately tracked; its existence is explicitly retained as a limitation in `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`. It does **not** reopen SC-INT-PRE-01 and must not be used to reopen accepted SC-INT-PRE-01 implementation/media/delivery scope.
- **Production gate:** no production-ready declaration may be made while `SC-DEF-001` remains open. Staging acceptance of SC-INT-PRE-01 does not imply resolution of this defect.
- **Authorization/execution boundary:** no code change, commit, push, deployment or hosted mutation is performed by recording this defect. The fix must be implemented and verified locally first under separate owner authorization; any later deployment/staging verification requires separate authorization.

## 5. Suggested remediation path (from SC-INT-PRE-01 §3.4 — proposed, not implemented)

The assessed safe direction is to **remove/relocate the root `apps/web/src/app/loading.tsx` streaming boundary** (which currently wraps `/store/*`, `/login`, `/register`, `/storefront-studio` and public forms) and add targeted loading shells inside appropriate route groups (the authenticated `(app)` group already has `(app)/loading.tsx`). Verify `/store/[slug]` missing → 404, existing → 200, `/store/demo` → 200, `/storefront-studio`, auth and public forms, workspace loading, error states and responsive browser behaviour; add/update integration and E2E assertions accordingly. No middleware pre-check or unrelated routing redesign is recommended.

## 6. Verification and closure requirements

- Local typecheck/build/ESLint/Prettier and relevant Jest/integration suites pass.
- Local Playwright/E2E assertions prove missing storefront returns 404 with not-found UX and existing storefront returns 200 without loading/error/valid rendering regressions.
- If separately authorised for staging, verify the same strict status contract against deployed staging without mutating hosted fixtures/data; document commit and deployment references and residual limitations.
- Close `SC-DEF-001` only when evidence is recorded and owner accepts the closure; update acceptance/approval/implementation/risks registers and the SC-INT-PRE-01 limitation list accordingly.
