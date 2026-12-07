# BOMI-IMPL-017 — Final Scope Reconciliation 001

**Date:** 7 December 2026.  
**Type:** Tightly scoped IMPL-017 completion (defect correction + evidence).  
**Status:** **IMPLEMENTED LOCALLY — NOT DEPLOYED; NOT COMMITTED; C-18 NOT RECORDED.**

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
| `pnpm test:e2e:onboarding` (apps/web) | **NOT RUN PASS** | Environment: Playwright Chromium binary missing (`pnpm exec playwright install` required on runner) |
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

## 8. Deployment requirements (await owner approval)

| Step | Owner action |
| ---- | ------------ |
| 1 | Review this reconciliation + diff |
| 2 | Approve **commit** and **Vercel Production** deploy (web only; no Render/DB change required) |
| 3 | Re-run `BOMI-IMPL-017-WP05-PRODUCTION-PWA-VERIFICATION-001.md` checklist items for **onboarding create UI** |
| 4 | Decide **C-18** package acceptance separately |

**Deploy surface:** `@bomi/web` only (`allowTenantScope` + `ApiForm`).

---

## 9. Updated IMPL-017 closure matrix proposal

| ID | Item | Prior | Proposed after local fix + deploy verify |
| -- | ---- | ----- | ---------------------------------------- |
| C-01 | WP01–WP04 delivered | DONE | **DONE** (unchanged) |
| C-16 | Hosted + PWA assurance | PARTIAL | **PARTIAL → NEAR COMPLETE** after Vercel deploy + PWA re-test of create path; A2–A7 API **PASS** retained |
| C-18 | Package owner acceptance | NOT RECORDED | **Still requires owner sign-off** after deploy verification |
| C-19–C-22 | R9 / RES / authority_limits | PLATFORM OPEN | **UNCHANGED** |
| **NEW-PWA-001** | Onboarding tenant-wide UI (P1-002/004) | FAIL | **FIX READY** — local code + Jest **PASS**; deploy pending |

Does **not** automatically set **ACCEPTANCE-READY** until owner confirms production PWA create path and C-18 criteria.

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

**STOP:** Await owner approval before commit, push, deploy, and C-18 acceptance.