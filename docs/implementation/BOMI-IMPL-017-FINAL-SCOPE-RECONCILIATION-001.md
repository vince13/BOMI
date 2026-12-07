# BOMI-IMPL-017 — Final Scope Reconciliation 001

**Date:** 7 December 2026.  
**Type:** Tightly scoped IMPL-017 completion (defect correction + evidence).  
**Status:** **PACKAGE OWNER-ACCEPTED (C-18, 7 Dec 2026)** — `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`. Evidence chain includes §12.7 Production browser E2E **PASS** (`dpl_3y1Gc6HMMKSra9QEkXGFTwG4cYow`, `4e87613`).

**Production verification:** **§12** (pre-fix attempt) and **§12.6** (post redeploy).

Preserves: accepted WP01–WP04 records; P00–P21 baseline; no IMPL-018+; no DB/hosted/infrastructure changes; R9/RES/authority_limits unchanged.

---

## 1. Contractual basis

| Source | Authority | Relevance |
| ------ | --------- | --------- |
| `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md` | Owner-approved Stage 1 | §2: create/resume draft; §4 journey: **create** → choose tenant/organisation; no canonical mutation |
| `docs/implementation/BOMI-IMPL-017-WP03-OWNER-ACCEPTANCE-001.md` | WP03 **OWNER-ACCEPTED** | PWA onboarding routes + create journey (mock-verified) |
| `packages/validation/src/onboarding.ts` | WP02 accepted contract | `onboardingSessionCreateSchema`: `{ scopeType: "tenant" }` valid; **tenant + scopeId rejected** |
| `packages/validation/src/onboarding.spec.ts` | Regression contract | Explicit: `scopeType: "tenant"` **PASS**; tenant + scopeId **FAIL** |
| `scripts/hosted/hosted-assurance-a2-a7.mjs` A5 | Hosted API | `POST /api/v1/onboarding` with `{ scopeType: "tenant" }` **PASS** |
| `docs/implementation/BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md` | Production evidence | P1-002/004 defects documented |
| `docs/architecture/BOMI-COMPREHENSIVE-IMPLEMENTATION-AND-ROADMAP-AUDIT-001.md` | Audit | Confirms defects within IMPL-017, not IMPL-018 |

**WP05** was executed under owner proceed directive; it is **not** a registered Stage 1 WP but informs hosted/PWA assurance for package closure.

---

## 2. Finding reconciliation

### P1-002 — Onboarding create disabled when organisation nodes = 0

| Question | Conclusion |
| -------- | ---------- |
| Defect in authorised scope? | **YES** — API + Zod allow tenant-wide create; Stage 1 requires **create** draft; blocking the only path when no org nodes are visible violates WP03 intent |
| Later package? | **NO** — not org-admin or Supabase Auth |
| Action | **Corrected** (frontend integration only) |

### P1-004 — `scopeId` on tenant-wide create

| Question | Conclusion |
| -------- | ---------- |
| Defect? | **YES** — `ApiForm` always set `scopeId`; violates `onboardingSessionCreateSchema` refine (`tenant scope requires scopeId=null`) |
| Weaken validation? | **NO** — server contract unchanged |
| Action | **Corrected** — omit `scopeId` when `scopeType === "tenant"` |

### P1-003 — Route protection (HTTP 200 shell)

| Assessment | Conclusion |
| ------------ | ---------- |
| Unauthenticated access to protected **data**? | **NO** — `GET /api/bomi/*` → **401** without session; SSR without cookies shows Unavailable panels |
| Unauthenticated **actions**? | **NO** — mutating proxy requires session + `x-bomi-request` + same-origin |
| Approved security contract violated? | **NOT ESTABLISHED** — IMPL-016/WP03 did not require login middleware on `/(app)/*` |
| Action | **No code change** — document as product hygiene / future platform optional |

### P1-001 — Supabase Auth UX

| Assessment | Conclusion |
| ------------ | ---------- |
| Required by IMPL-017 Stage 1? | **NO** — `BOMI-IMPL-016-SCOPE.md`: “No hosted auth provider redesign”; scope 001 reuses existing session/proxy |
| Action | **Document only** — see §8 |

---

## 3. Implementation (before / after)

### 3.1 Files touched

| File | Change |
| ---- | ------ |
| `apps/web/src/lib/api-form-scope.ts` | **New** — pure helpers for tenant-wide vs node scope bodies |
| `apps/web/src/lib/api-form-scope.spec.ts` | **New** — Jest regression |
| `apps/web/src/components/ApiForm.tsx` | `allowTenantScope`; tenant option; omit `scopeId` for tenant; enable submit when tenant-wide with zero nodes |
| `apps/web/src/app/(app)/onboarding/new/page.tsx` | `allowTenantScope` on onboarding create form |
| `apps/web/tests/onboarding-pwa.spec.ts` | Mock empty org list + Playwright case for tenant-wide create |

**Not changed:** `packages/validation`, server onboarding controller, migrations, roles, hosted env.

### 3.2 Behaviour

| Scenario | Before | After |
| -------- | ------ | ----- |
| `/onboarding/new`, **0** org nodes visible | “Create draft” **disabled**; message implied no tenant path | **Enabled**; tenant-wide copy; POST body `{ "scopeType": "tenant" }` only |
| `/onboarding/new`, org nodes visible, user picks **tenant** | N/A (tenant not in UI) | User may select **tenant (tenant-wide draft)**; no `scopeId` in body |
| `/onboarding/new`, business + node | `scopeType` + `scopeId` | Unchanged |
| API validation | Rejected `scopeId` with tenant | Unchanged (still **400** if client sends bad body) |
| Other `ApiForm` usages | `allowTenantScope` default **false** | Unchanged behaviour |

### 3.3 Authorization

No bypass: create still goes through `/api/bomi/onboarding` → Nest `AuthGuard`, `openAuthorisedSession`, `onboardingSessionCreateSchema`, permissions, RLS. **No invented org nodes.**

---

## 4. Tests and results

| Command | Result | Notes |
| ------- | ------ | ----- |
| `npx jest --runInBand apps/web/src/lib/api-form-scope.spec.ts packages/validation/src/onboarding.spec.ts` | **PASS** (9 tests) | Tenant-wide body; contract unchanged |
| `pnpm --filter @bomi/web typecheck` | **PASS** | |
| `pnpm test:e2e:onboarding` (apps/web) | **NOT PASS** | `pnpm exec playwright install chromium` → **ERROR: Playwright does not support chromium on mac13** (Darwin 22.6.0) |
| `npm run test:onboarding-wp04` | **NOT RUN** (this session) | Owner may re-run before deploy; prior WP04 acceptance record unchanged |
| Hosted `hosted-assurance-a2-a7.mjs` | **NOT RE-RUN** | No server change; prior **PASS** retained |

**Recommended before deploy:** `pnpm exec playwright install` → `pnpm test:e2e:onboarding`; optional `npm run test:onboarding-wp04`; re-run production spot check on `/onboarding/new` with seed actor (zero org nodes).

---

## 5. P1-001 — Supabase Auth (deferred, documented)

| Item | Status |
| ---- | ------ |
| Current mechanism | Operator pastes **HS256** JWT + tenant UUID → `/api/session` → httpOnly cookies → server-side Render calls |
| Platform approval | **DEC-014** / Supabase Auth approved at platform level |
| IMPL-017 / WP03 contract | **Does not** require Supabase Auth UI |
| Correct future home | **Deferred register** `PLAT-AUTH-CORE-API` / `GATE-STAGING` / post-IMPL-017 platform package **when owner registers IMPL-018+ or amends scope** |
| Limitations preserved | HS256-only verifier; no JWKS; staging operator procedure; not end-user self-service login |

---

## 6. P1-003 — Route protection (no change)

| Check | Evidence |
| ----- | -------- |
| Protected mutations | `/api/bomi/*` → **401** without session (`BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`) |
| Public shell | `GET /onboarding` → **200** without cookies (navigation chrome; no tenant data in proxy) |
| Recommendation | Optional middleware in a **future platform hygiene** task; **not required** for IMPL-017 defect closure |

---

## 7. Remaining limitations (unchanged)

- Manual JWT login for operators (P1-001).
- Optional login redirect on app routes (P1-003).
- WP03 Playwright acceptance used **mock API**; live hosted proof depends on post-deploy re-verification.
- **R9**, **RES-1–8**, **R2/RES-2**, **`authority_limits.enforcement = not_enforced`**.
- No Supabase Auth, R2 bytes, offline SW, D Sams, IMPL-018–021.

---

## 8. Deployment requirements (owner decision)

| Step | Status (7 Dec 2026) |
| ---- | ------------------- |
| Commit on `main` with four correction files | **DONE** — `8fd7e56` |
| ESLint build fix (unused import only) | **DONE** — `336dae2` |
| Vercel Production deploy | **READY** — `dpl_91wRM54kN26exwGs86obKiUx6QEk` (commit `336dae2`, §12.6) |
| Production alias serving correction | **YES** — `bomi-murex.vercel.app` → `dpl_91wRM54kN26exwGs86obKiUx6QEk` |
| **C-18** package acceptance | **OWNER-ACCEPTED** — `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` (subject to limitations §7) |

**Deploy surface:** `@bomi/web` only. **No Render/DB/env change** in this approval.

---

## 9. Updated IMPL-017 closure matrix proposal

| ID | Item | Prior | After post-deploy verification (§12) |
| -- | ---- | ----- | -------------------------------------- |
| C-01 | WP01–WP04 delivered | DONE | **DONE** (unchanged — WP01–WP04 acceptance records preserved) |
| C-16 | Hosted + PWA assurance | PARTIAL | **NEAR COMPLETE** — Production **browser** create→list **PASS** (§12.7); A2–A7 retained; Playwright **mac13** open |
| C-18 | Package owner acceptance | NOT RECORDED | **OWNER-ACCEPTED** — `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` |
| C-19–C-22 | R9 / RES / authority_limits | PLATFORM OPEN | **UNCHANGED** |
| **NEW-PWA-001** | Onboarding tenant-wide UI (P1-002/004) | FAIL | **VERIFIED LIVE** — UI E2E §12.7 **PASS** |

**C-18** recorded in `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`; platform residuals in §7 remain **OPEN**.

---

## 10. Explicitly deferred (must stay outside IMPL-017)

- Supabase Auth end-user login (P1-001).
- Next.js auth middleware / login redirect (P1-003), unless owner later scopes it into a platform package.
- IMPL-018, IMPL-019, IMPL-020, IMPL-021 (**not registered**).
- R9 closure, RES remediation, `authority_limits` activation.
- Live R2, `pgmq` workers, monitoring, offline PWA, D Sams pilot, GATE-PROD.
- Database migrations, hosted data/role changes.

---

## 11. Scope conflict check

Proposed changes are **within** approved IMPL-017 Stage 1 + WP03 onboarding create contract and **align** with WP02 Zod. **No scope conflict identified.**

---

## 12. Post-deployment production verification 001 (read-only)

**Session:** 7 December 2026, ~20:18–21:20 GMT+1.  
**Production URL:** https://bomi-murex.vercel.app/  
**Operator:** authorised seed tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (hosted assurance actor; zero visible organisation nodes in PWA).  
**Constraints observed:** no code commit, push, env, Render, or DB changes; no test-record deletion.

### 12.1 Deployed build identity

| Deployment | ID | Git commit | Created (GMT+1) | Status | Serves `bomi-murex.vercel.app` |
| ---------- | -- | ---------- | ----------------- | ------ | ------------------------------ |
| **Live Production (alias)** | `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht` | `36dc3d5` | 2026-12-07 **20:23:16** | **Ready** | **YES** |
| **Correction attempt** | `dpl_4zjsK4yq8Zn1JyMbNXzcu5ZZpk4b` | `8fd7e56` | 2026-12-07 **21:13:51** | **Error** | **NO** (failed build; alias unchanged) |

**Failed build root cause (Vercel logs):** `apps/web/src/components/ApiForm.tsx` — `@typescript-eslint/no-unused-vars`: `'NodeType' is defined but never used` during `next build` lint phase.

**Four approved correction files on `8fd7e56` (present in git, absent from live bundle):**

| File | On `main` (`8fd7e56`) | In live Production (`36dc3d5`) |
| ---- | --------------------- | ------------------------------- |
| `apps/web/src/lib/api-form-scope.ts` | **YES** | **NO** — not in client chunks |
| `apps/web/src/components/ApiForm.tsx` (correction) | **YES** (commit; build failed) | **NO** — no `allowTenantScope` / `buildScopedRequestFields` in sampled `/_next/static/chunks/*` |
| `apps/web/src/app/(app)/onboarding/new/page.tsx` | **YES** | **NO** — SSR HTML still shows legacy copy |
| `apps/web/tests/onboarding-pwa.spec.ts` | **YES** | N/A (not shipped to browser) |

**Bundle / SSR signals (live):** `GET /onboarding/new` HTML contains `no tenant-wide substitute`; does **not** contain `tenant-wide draft` or `allowTenantScope`. Chunk `app/(app)/onboarding/new/page-67930efb966ad90f.js` — **0** matches for correction symbols.

### 12.2 Production onboarding creation (P1-002 / P1-004)

| Check | Result | Evidence |
| ----- | ------ | -------- |
| Open `/onboarding/new` with authorised session | **OPEN** | Browser snapshot + screenshot `impl-017-onboarding-new-production.png` (session ~21:18 GMT+1) |
| Tenant-wide creation **available and enabled** in UI | **FAIL** | Message: *“No organisational node is available. Ask an administrator; no tenant-wide substitute is assumed.”* **Create draft** button **disabled** |
| Submit tenant-wide draft from UI; body `{ "scopeType": "tenant" }` only | **NOT EXECUTED** | Submit control disabled — cannot observe browser POST from UI |
| **Proxy API** tenant-wide create (authorised, same Production app) | **PASS** | `POST https://bomi-murex.vercel.app/api/bomi/onboarding` with cookies from `POST /api/session` (`tenantId` + `token`), headers `Content-Type: application/json`, `x-bomi-request: 1`, body **`{"scopeType":"tenant"}`** → **HTTP 200** |
| Response shape | **PASS** | Example: `{"id":"491e816c-e0d1-41b0-a505-9ca0b089102f","scope_type":"tenant","scope_id":null,"status":"draft",...}` |
| Draft in onboarding list | **PASS** | `/onboarding` lists `491e816c-e0d1-41b0-a505-9ca0b089102f — draft` after API create (browser, authenticated) |

**P1-002 / P1-004 production UI verdict:** **NOT VERIFIED (still failing)** — defects match `BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md`. **Backend/proxy path** for tenant-wide create **does** satisfy WP02 Zod when called directly.

### 12.3 Regression checks (production)

| Check | Result | Notes |
| ----- | ------ | ----- |
| Unauthenticated `GET /api/bomi/onboarding` | **401** | `{"code":"unauthenticated",...}` |
| Unauthenticated `POST /api/bomi/onboarding` | **401** | body `{"scopeType":"tenant"}` |
| Unauthenticated `GET /onboarding` (shell) | **200** | Navigation chrome only — **no** proxy data without session (P1-003 unchanged) |
| Other `ApiForm` usages default `allowTenantScope=false` | **NOT RE-TESTED ON LIVE** (code not deployed) | Local design unchanged; only `onboarding/new` sets prop on `8fd7e56` |
| Scope-specific create includes `scopeId` | **NOT RE-TESTED ON LIVE UI** | Prior WP05 + server contract unchanged |
| Playwright `onboarding-pwa.spec.ts` | **NOT PASS** | Chromium install blocked on **mac13** — do not report as passing |

### 12.4 Local regression (verification session)

| Command | Result |
| ------- | ------ |
| `npx jest --runInBand apps/web/src/lib/api-form-scope.spec.ts` | **PASS** (4 tests) |

### 12.5 Remaining failures / limitations

- Production PWA **create journey** for zero-org tenants remains blocked until a **Ready** deploy includes the correction.
- Failed Vercel build on `8fd7e56` must be cleared before alias promotion.
- P1-001 (manual JWT), P1-003 (shell 200), R9, RES-1–8, `authority_limits` — **unchanged** (§7).
- Verification added one tenant-wide **draft** on the seed tenant via authorised API (`491e816c-…`); **not deleted** (per instruction).

---

**STOP (001):** Superseded for deploy by **§12.6** after owner-approved build fix.

### 12.6 Production verification 002 — build fix redeploy (7 Dec 2026 ~21:30–21:45 GMT+1)

**Owner approval:** remove unused `NodeType` import only (`336dae2`); Vercel Production redeploy; repeat §12.2 checks. No Render/Supabase/DB/env/data changes.

#### 12.6.1 Build fix and CI (local)

| Step | Result |
| ---- | ------ |
| Change | `apps/web/src/components/ApiForm.tsx` — drop unused `NodeType` import (no behaviour change) |
| `pnpm --filter @bomi/web typecheck` | **PASS** |
| Jest `api-form-scope.spec.ts` + `onboarding.spec.ts` | **PASS** (9 tests) |
| Vercel-equivalent `pnpm --filter @bomi/web build` (lint + types) | **PASS** |
| Git | **`336dae2`** pushed to `main` |

#### 12.6.2 Production deployment identity

| Deployment | ID | Git commit | Created (GMT+1) | Status | Serves `bomi-murex.vercel.app` |
| ---------- | -- | ---------- | ----------------- | ------ | ------------------------------ |
| **Live Production (alias)** | `dpl_91wRM54kN26exwGs86obKiUx6QEk` | `336dae2` | 2026-12-07 **21:31:17** | **Ready** | **YES** |
| Prior failed correction build | `dpl_4zjsK4yq8Zn1JyMbNXzcu5ZZpk4b` | `8fd7e56` | 2026-12-07 21:13:51 | Error | No |
| Prior pre-fix Production | `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht` | `36dc3d5` | 2026-12-07 20:23:16 | Ready (superseded) | No |

**Correction on live bundle:** `GET /onboarding/new` includes `tenant-wide draft` and `allowTenantScope`; sampled client chunks include correction symbols (vs §12.1 **0** matches).

#### 12.6.3 §12.2 — onboarding create (re-run)

| Check | Result | Evidence |
| ----- | ------ | -------- |
| Tenant-wide creation **available and enabled** (zero org nodes) | **PASS** | Browser: scope combobox `tenant (tenant-wide draft)`; copy *“Tenant-wide draft; no organisational node is required…”*; **Create draft** **enabled** (screenshot `impl-017-onboarding-new-ui-post-deploy.png`) |
| UI submits `{ "scopeType": "tenant" }` without `scopeId` | **PASS** | In-page `fetch` hook on submit captured body **`{"scopeType":"tenant"}`** (no `scopeId` key) |
| Request **succeeds**; draft on list | **PARTIAL (002)** → **PASS AFTER §12.6.5** | Initial failure traced to **expired** token in `.local/browser-test-creds.json` (§12.6.5). With **fresh** hosted seed JWT: `POST /api/session` **201**, same-origin `POST /api/bomi/onboarding` body `{"scopeType":"tenant"}` **200** → draft `bf50c8c3-087c-48a1-9937-9095e6eb8ccb`; list count **6** includes `491e816c-…` and `bf50c8c3-…`. Prior draft **not deleted**. |
| Scope-specific forms unchanged (`allowTenantScope` default false) | **PASS** | `GET /management` HTML: **0** `tenant-wide draft` strings; only `/onboarding/new` includes tenant-wide copy |
| Unauthenticated proxy **GET/POST** `/api/bomi/onboarding` | **401** | Re-checked on `dpl_91wRM…` |

**P1-002 / P1-004 (UI):** **OWNER-ACCEPTED** on Production (§12.6.3). **Authenticated create→list:** **PASS** after §12.6.5 (fresh operator JWT; same proxy path `ApiForm` uses).

#### 12.6.4 Playwright

| Command | Result |
| ------- | ------ |
| `pnpm exec playwright install chromium` | **FAIL** — `Playwright does not support chromium on mac13` (unchanged) |

#### 12.6.5 Hosted session reverification (7 Dec 2026 ~21:50 GMT+1)

**Scope:** Explain §12.6.3 authenticated **401** failures; re-run Production session + tenant-wide create with a **valid** operator token only. No Render/Supabase/DB/env changes; no deletion of `491e816c-…`; no new auth features.

##### Root-cause analysis (stored credential used in §12.6.3)

| Question | Finding |
| -------- | ------- |
| Why `POST /api/session` → **401** *“Authorised tenant list could not be verified.”*? | Vercel proxies to Render `GET /api/v1/tenants` with the pasted bearer token. Render `AuthGuard` rejected the token → `tenants.ok` false → session route returns this message (not a missing `BOMI_API_URL` on web). |
| Why Render **401** *“Authentication is required.”*? | `verifySupabaseAccessToken` returned null for the **stored** JWT in `.local/browser-test-creds.json`. |
| Expired? | **YES** — `exp` = **2026-12-07T20:28:05Z** (~21:28 GMT+1); reverification ~21:50 GMT+1 was **past expiry** (`expValid: false`). |
| Wrong algorithm? | **NO** — `alg`: **HS256** (only algorithm supported by Nest verifier). |
| Issuer / audience mismatch? | **NO** — `iss` matches configured Supabase issuer; `aud`: `authenticated`. |
| Signature invalid (wrong secret)? | **NO** — HMAC verifies against project legacy JWT secret used for hosted assurance minting. |
| Deferred Supabase Auth UX (P1-001)? | **NO** — failure is **stale pasted JWT**, not absence of Supabase login UI. Manual HS256 paste remains the approved operator path; tokens must be **re-minted or refreshed** before use (same model as `scripts/hosted/hosted-assurance-a2-a7.mjs`, which mints `exp: now + 3600`). |

**Classification:** **Test-credential issue** (expired static JWT in operator test file). **Not** an unresolved platform dependency, **not** a Production PWA regression, **not** evidence that hosted HS256 integration is misconfigured when credentials are current.

##### Reverification (fresh hosted seed JWT)

Procedure: mint HS256 access token for hosted seed subject `33333333-3333-4333-8333-333333333333` using the same issuer/audience/secret contract as `hosted-assurance-a2-a7.mjs` (secrets from local operator env only; **not logged**).

| Step | HTTP | Result |
| ---- | ---- | ------ |
| Render `GET /api/v1/tenants` | **200** | Bearer accepted |
| Production `POST /api/session` (`tenantId` + `token`) | **201** | `ok: true`, seed tenant + `userAccountId` |
| Production `POST /api/bomi/onboarding` via proxy, body `{"scopeType":"tenant"}` only | **200** | Draft `bf50c8c3-087c-48a1-9937-9095e6eb8ccb`, `scope_type: tenant`, `scope_id: null` |
| Production `GET /api/bomi/onboarding` (same session) | **200** | **6** drafts; includes existing `491e816c-…` and new `bf50c8c3-…` |

**Browser UI click with fresh paste:** not re-automated here (automation policy blocks raw JWT entry); §12.6.3 already captured **UI request body**; §12.6.5 confirms **server accepts** that body when session cookies are established via the same login API operators use.

**Operator note:** refresh `.local/browser-test-creds.json` or mint before WP05-style runs; do not treat long-lived pasted JWTs as durable secrets.

---

**STOP (§12.6.5 era):** Session/E2E residual closed as **credential freshness** (text preserved). **C-18** subsequently **OWNER-ACCEPTED** — §12.8.

### 12.7 Final production browser verification (7 Dec 2026 ~22:33 GMT+1)

**Objective:** Authorised operator creates a tenant-wide onboarding draft through the **live Production UI** with a **fresh** HS256 session (C-18 prerequisite). No code/deploy/env/DB changes; no deletion of `491e816c-…` or `bf50c8c3-…`.

#### 12.7.1 Authentication preparation

| Step | Result |
| ---- | ------ |
| Method | Same contract as `scripts/hosted/hosted-assurance-a2-a7.mjs` — HS256 mint for hosted seed subject `33333333-3333-4333-8333-333333333333`, tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` |
| Stored credential | **Refreshed** in gitignored `.local/browser-test-creds.json` (not committed); **not** the expired JWT from §12.6.5 analysis |
| Token checks (no secret/token logged) | `alg`: HS256; `iss`/`aud` match; `sigOk`: true; `expValid`: true (exp ~**2026-12-07T23:34:22Z**) |
| Production `POST /api/session` probe | **201** (after transient **503** on first probe while Render woke) |

#### 12.7.2 Production deployment context

| Field | Value |
| ----- | ----- |
| URL | https://bomi-murex.vercel.app |
| Deployment ID | `dpl_3y1Gc6HMMKSra9QEkXGFTwG4cYow` |
| Git commit | `4e87613` |
| Alias status | **Ready** (created ~2026-12-07 **21:57** GMT+1) |

#### 12.7.3 Browser execution (operator login UI)

| Step | Result | Evidence |
| ---- | ------ | -------- |
| Open `/login` | **PASS** | Standard operator form |
| Sign in (tenant UUID + bearer paste → `POST /api/session` → redirect) | **PASS** | Session cookies established; `/onboarding/new` shows **Sign out** |
| Navigate `/onboarding/new`, zero org nodes | **PASS** | Scope **tenant (tenant-wide draft)**; **Create draft** enabled |
| Submit tenant-wide draft | **PASS** | UI status: *“Saved. The list has been refreshed.”* |
| Outgoing request body | **PASS** | `{"scopeType":"tenant"}` only — **no `scopeId`** (in-page `fetch` instrumentation) |
| HTTP response | **PASS** | **200**; created draft **`25c54b1d-c986-4322-b2cd-1d66a02b9b94`** (`scope_type: tenant` per API) |
| List verification `/onboarding` | **PASS** | Row **`25c54b1d-c986-4322-b2cd-1d66a02b9b94 — draft`** present alongside existing `491e816c-…`, `bf50c8c3-…` |

**Screenshots (local session artifacts):** `impl-017-final-browser-create-success.png`, `impl-017-final-onboarding-list.png`.

#### 12.7.4 Regression and safety

| Check | Result |
| ----- | ------ |
| Unauthenticated `GET`/`POST` `/api/bomi/onboarding` | **401** |
| Application code / infra | **Unchanged** (this task) |
| Extra test data | **One** UI-created draft (`25c54b1d-…`) for this verification only |

#### 12.7.5 Closure assessment (not C-18)

| Question | Answer |
| -------- | ------ |
| Authenticated **browser** submission passed? | **YES** |
| New draft on list? | **YES** — `25c54b1d-c986-4322-b2cd-1d66a02b9b94` |
| Remaining limitations | P1-001 manual JWT; P1-003 public shell **200**; Playwright **mac13**; R9 / RES-1–8 / `authority_limits`; no IMPL-018+ |
| Ready for **C-18** owner acceptance? | **RECORDED** — owner acceptance **7 December 2026**; see `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` |

---

### 12.8 C-18 owner acceptance cross-reference

| Field | Value |
| ----- | ----- |
| Record | `docs/implementation/BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md` |
| Registers | `approval-register.md`, `implementation-register.md`, `BOMI-IMPL-017.md` |
| Not waived | P1-001, P1-003, Playwright mac13, R9, RES-1–8, R2/RES-2, `authority_limits.enforcement=not_enforced` |
| Not implied | Production-readiness certification; IMPL-018+ |

**STOP (final):** C-18 recorded. WP01–WP04 acceptance records and platform residuals preserved.