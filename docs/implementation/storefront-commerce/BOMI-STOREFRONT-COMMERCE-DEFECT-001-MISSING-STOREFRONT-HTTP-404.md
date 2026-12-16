# BOMI Storefront Commerce — defect 001: missing storefront returns HTTP 200 instead of 404

**Defect ID:** `SC-DEF-001`  
**Date recorded:** 16 December 2026  
**Date resolved (local):** 16 December 2026 — commit `58790f6`  
**Date resolved (hosted staging):** 16 December 2026 — see `BOMI-STOREFRONT-COMMERCE-SC-DEF-001-HOSTED-VERIFICATION-001.md`  
**Package affected:** Storefront Commerce public template routing (SC-INT-PRE-01 adjacent, but **not** an SC-INT-PRE-01 acceptance failure)  
**Status:** **CLOSED — LOCAL + HOSTED STAGING VERIFIED** (owner acceptance: local implementation; hosted HTTP 404/200 confirmed on Vercel after auto-deploy)

---

## 1. Description and observed evidence

When a customer requested a missing or unpublished storefront slug under `/store/[slug]`, the route rendered the genuine route-specific “Storefront not found.” UI, but the HTTP response status was **200** instead of **404**.

- Hosted staging browser verification (`2026-12-15`, commit `5fee48c`): missing slug HTTP **200** with not-found UI (`.local/evidence/sc-int-pre-01-hosted-browser-20261215.json`).
- Existing published storefront returned HTTP **200** with correct content.

---

## 2. Root cause

`apps/web/src/app/loading.tsx` was a **root-level** App Router `loading.tsx`. It wrapped **all** routes (including `/store/[slug]`) in a streaming Suspense boundary. The storefront page (`apps/web/src/app/store/[slug]/page.tsx`) loads data and calls `notFound()` when the slug does not match the configured template or upstream reports not-found. By then the root streaming boundary had already committed an HTTP **200** shell; Next.js rendered `store/[slug]/not-found.tsx` inside that response. UI was correct; HTTP status was wrong.

---

## 3. Correction (implemented)

| Action | Detail |
|--------|--------|
| Remove root boundary | Deleted `apps/web/src/app/loading.tsx` |
| Preserve loading UX elsewhere | Added route-level `loading.tsx` for `login/`, `register/`, `storefront-studio/`, and `f/` using shared `PublicRouteLoading` |
| **No** `/store/loading.tsx` | Avoid reintroducing a streaming shell on the storefront segment that would break strict `notFound()` status |
| Workspace | Unchanged — `(app)/loading.tsx` and `(app)/orders/loading.tsx` remain |

Storefront logic (`page.tsx`, `not-found.tsx`, BFF, API) unchanged except boundary placement.

---

## 4. Regression evidence

| Command | Result |
|---------|--------|
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** |
| Production `next start` + `curl` wrong slug / template slug | **404** / **200** (local, env: `STOREFRONT_TEMPLATE_*`, `BOMI_API_URL`) |
| `pnpm exec jest --runInBand --testPathPatterns=storefront-public.server` | **19/19 PASS** |
| Playwright `tests/storefront-public-resilience.spec.ts` (env: `BOMI_STOREFRONT_RESILIENCE_E2E=1`, template env, mock API `:4000`) | **11/11 PASS** — includes strict **404** missing/malformed slug, refresh on missing, **200** valid storefront + reload, demo, timeout/503, checkout/delivery, responsive overflow |

**Not run under this authorization:** hosted Render/Vercel redeploy; disposable `pnpm test:storefront-disposable`; full monorepo Jest; SC-NOT hosted acceptance.

---

## 5. Acceptance criteria (met locally)

1. Missing slug → **HTTP 404** + “Storefront not found.” UI ✅  
2. Valid template slug → **HTTP 200** + catalogue ✅  
3. Malformed / non-matching slug → **404** without upstream calls ✅  
4. Not-found UX unchanged ✅  
5. Auth/public-form loading shells preserved on non-store routes ✅  
6. Automated tests assert strict status contract ✅  

---

## 6. Hosted staging verification (16 December 2026)

After `58790f6` reached `origin/main`, Vercel (`bomi-murex.vercel.app`) returned **404** for unknown/malformed `/store/[slug]` and **200** for `staging-smoke-mxnoso8g`. Render API deploy `dep-dchficvf3r2c739nknf0` (same commit) live; `/health` **200**.

Evidence: `BOMI-STOREFRONT-COMMERCE-SC-DEF-001-HOSTED-VERIFICATION-001.md`.

## 7. Residual / separate tracking

- Opt-out route `/store/[slug]/notifications/opt-out` for a wrong slug may return **HTTP 200** with “link not valid” UX — **separate** from SC-DEF-001; do not reopen this defect.

---

## 8. Scope boundary (unchanged)

No middleware slug pre-check, no API/SQL/commerce behaviour changes, no SC-NOT/SC-INT functional changes, no D Sams/zList changes, no production deploy.

**Relationship to SC-INT-PRE-01:** defect was separately tracked; resolution does not reopen SC-INT-PRE-01 acceptance scope.

---

## 9. References

- Implementation: commit on `main` (SC-DEF-001 closure push)
- Tests: `apps/web/tests/storefront-public-resilience.spec.ts`
- Prior assessment: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-IMPLEMENTATION-001.md` §3.4