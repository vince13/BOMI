# BOMI-IMPL-017 — WP05 Production PWA End-to-End Verification 001

**Date:** 7 December 2026 (verification session ~19:15–19:35 UTC).  
**Status:** Verification complete — **not** owner acceptance of IMPL-017; **not** closure of R9, RES-1–8, R2/RES-2, or authority-enforcement residuals.

**Targets (unchanged infrastructure):**

| Layer | URL / identifier |
| ----- | ---------------- |
| Production PWA | https://bomi-murex.vercel.app/ |
| Production deployment | `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht` (alias `bomi-murex.vercel.app`; build ~31s, Ready) |
| Render API | https://bomi-gtxf.onrender.com (`srv-dcbdslflk1mc73d6v2qg`) |
| Hosted DB | Supabase project `wadhuazwjgyvdcfceunu` (seed tenants `aaaaaaaa-…`, `bbbbbbbb-…`) |

**Test actor:** hosted seed subject `33333333-3333-4333-8333-333333333333`, tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (approved staging seed procedure only; no new production tenants or accounts created).

---

## 1. Production deployment and Vercel environment

| Check | Result | Evidence |
| ----- | ------ | -------- |
| Production alias serves latest deploy | **PASS** | `npx vercel inspect https://bomi-murex.vercel.app` → `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht`, aliases include `bomi-murex.vercel.app` |
| `BOMI_API_URL` present on Production | **PASS** | `npx vercel env ls production` → key `BOMI_API_URL`, environments **Production** (and Preview), type Config, created same day as deploy |
| Production build picked up API URL (behavioural) | **PASS** | `POST https://bomi-murex.vercel.app/api/session` with valid HS256 JWT → **201**; server calls Render `/api/v1/tenants` and `/api/v1/auth/session` (would **503/403** if `BOMI_API_URL` missing or pointed at localhost on Vercel) |
| No localhost fallback on Vercel runtime for authenticated flows | **PASS** | Same session POST + `GET /api/bomi/onboarding` with session cookies → **200** JSON array from live data (not empty stub) |
| Secret values not printed in this verification | **PASS** | Reports use hostnames and status codes only |

**Note:** Deliberate pull of decrypted Vercel env to disk was **not** performed (avoids copying secrets into workspace). Behavioural proof above is the acceptance evidence for correct Render wiring.

**Code reference (local dev fallback only):** `apps/web/src/lib/api.server.ts` uses `process.env.BOMI_API_URL ?? "http://127.0.0.1:4000"` — applies only when the variable is unset (not the case on Production after owner configure).

---

## 2. Security and transport configuration

| Check | Result | Evidence |
| ----- | ------ | -------- |
| PWA served over HTTPS | **PASS** | `curl -D -` → `strict-transport-security`, HTTP/2 |
| API served over HTTPS | **PASS** | `GET https://bomi-gtxf.onrender.com/health` → **200** |
| JWT / DB admin / Supabase service credentials in `apps/web` client bundle | **PASS** (none found) | Repo grep: no `NEXT_PUBLIC_*` Supabase/DB secrets; sampled `_next/static` JS from `/login` — no `jwt_secret`, `DATABASE_URL`, `postgres://`, or `127.0.0.1:4000` |
| Browser calls Nest API directly | **NOT USED** (by design) | UI uses same-origin `/api/bomi/*` and server components use server-side `fetch` to Render; tokens stay in **httpOnly** cookies (`bomi_access_token`, `bomi_tenant_id`) |
| CORS (browser → Render) | **NOT APPLICABLE** | No cross-origin browser requests to Render observed; proxy pattern avoids exposing API CORS to end users |
| Session cookies | **PASS** | `session.server.ts`: `httpOnly`, `secure` in production, `sameSite: lax`, `maxAge` 8h |
| CSRF on mutating proxy | **PASS** | `POST/PATCH /api/bomi/*` require `x-bomi-request: 1` + same-origin checks |
| Unauthenticated API proxy | **PASS** | `GET /api/bomi/onboarding` without cookies → **401** |

---

## 3. Browser and device coverage

| Surface | Result | Evidence |
| ------- | ------ | -------- |
| Desktop browser (automation) | **PASS** | Production `/login` → sign-in → `/` Owner workspace → `/onboarding` list → `/onboarding/new` |
| Mobile viewport (390×844) | **PASS** | CDP `Emulation.setDeviceMetricsOverride` on `/onboarding/new`; layout/nav usable (horizontal nav scroll) |
| PWA manifest | **PASS** (minimal) | `GET /manifest.webmanifest` → name, `display: standalone`, theme/background colours |
| Service worker / offline | **NOT IMPLEMENTED** | `GET /sw.js` → **404**; aligns with deferred `PLAT-OFFLINE-SYNC` (not a regression vs current scope) |
| Critical client console errors during login + onboarding navigation | **NOT OBSERVED** | Automation flow completed without visible error alerts; no automated console capture hook in this run |

---

## 4. Authentication and tenant flow

| Step | Result | Evidence |
| ---- | ------ | -------- |
| User can authenticate via PWA login | **PASS** (staging procedure) | Browser: tenant UUID + HS256 JWT → **201** `/api/session` → redirect `/` with **Authorised session** panel (`userAccountId` `11111111-…`, tenant `aaaaaaaa-…`) |
| Supabase Auth sign-in UI (email/OAuth) | **NOT IMPLEMENTED** | Login is manual bearer paste (`LoginForm.tsx`); no Supabase client in web app |
| Token accepted by Render API | **PASS** | Session establishment calls Render; A2 **PASS** (direct API) |
| Authenticated actor on API | **PASS** | `GET /api/session` while logged in → `authenticated: true` + `userAccountId` |
| Tenant context | **PASS** | Cookie `bomi_tenant_id`; API calls include `x-tenant-id` server-side |
| Cross-tenant isolation (API) | **PASS** | A3 **PASS**; spot check Render `legal-entities` with tenant B header → **403** |
| Session survives refresh | **PASS** | Two consecutive `GET /` with same cookie jar → both include **Authorised session** |
| Logout clears session and blocks proxy | **PASS** | `POST /api/session/sign-out` → **303** `Location: /login` + expired cookies; then `GET /api/session` → `authenticated: false`; `GET /api/bomi/onboarding` → **401** |
| Unauthenticated “protected” pages | **PARTIAL FAIL** | `GET /onboarding` without cookies → **200** (shell + empty/unavailable panels); **no** redirect to `/login`. Data gated; navigation shell still exposed (see P1-003) |

**Database role model (API path):** Unchanged from WP05 hosted evidence — Render `DATABASE_URL_APP` with `bomi_login` → transaction-local `SET LOCAL ROLE bomi_app` (direct `pg` check in prior session; not re-run destructive DB tests in this PWA pass).

---

## 5. Onboarding end-to-end (deployed PWA)

| Check | Result | Evidence |
| ----- | ------ | -------- |
| Onboarding list loads (authenticated) | **PASS** | Browser `/onboarding`: **Business onboarding**; table/list shows **3** draft sessions (API-created test data) |
| Open existing session | **PASS** | `GET /onboarding/a31068fa-846e-4f0b-b2be-b38ffff20578` with session cookie → **200**, **Onboarding workspace**, status **draft** |
| Onboarding create via **UI** (`/onboarding/new`) | **FAIL** | **Create draft** disabled; copy: *“No organisational node is available…”* — `ApiForm` requires org scope nodes; seed actor sees **0** org nodes on Owner workspace |
| Onboarding create via **PWA proxy** (integration path) | **PASS** | `POST /api/bomi/onboarding` with session + `x-bomi-request: 1`, body `{ "scopeType": "tenant" }` → **200** (same as A5 semantics) |
| Onboarding create via proxy with `scopeId` = tenant UUID | **FAIL** (validation) | **400** `validation_failed` — mismatch with API allowed tenant-wide create (see P1-004) |
| Validation errors surfaced in UI | **NOT TESTED** | Create button disabled — could not drive invalid submit through form |
| Refresh preserves list state | **PASS** | List content consistent across navigations in browser session |
| Tenant boundaries on list/detail | **PASS** | Sessions belong to authorised tenant; A3/A4 assurance |

---

## 6. Browser ↔ API integration (beyond A2–A7)

| Check | Result | Evidence |
| ----- | ------ | -------- |
| `POST /api/session` → Render | **PASS** | **201** |
| Server-rendered `GET /` → Render data | **PASS** | Metrics and panels populated where permissions allow; audit panel shows `permission_denied` (expected for limited test grants) |
| Client `ApiForm` → `/api/bomi/*` → Render | **PASS** (where enabled) | Proxy **200** for onboarding list; mutating create works with correct JSON body |
| Direct browser → Render | **NOT USED** | Confirms integration is **Vercel server + proxy**, not public CORS API |

---

## 7. Hosted assurance A2–A7 (retained + re-run)

**Prior PASS evidence:** `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` §2 (Render TLS fix `uselibpqcompat=true`).

**Re-run (this session):**  
`BOMI_API_URL=https://bomi-gtxf.onrender.com` + JWT env from root `.env.local` →  
`node scripts/hosted/hosted-assurance-a2-a7.mjs` → **A2–A7 all PASS** (unchanged).

Direct API assurance **does not** prove PWA UI completeness; browser sections §4–§5 cover that gap.

---

## 8. Application readiness vs Release 1 intent (observations)

**Connected and real (not mock):** Owner, Management, Finance, Procurement, Inventory, Assets, F&B, Workflow, Evidence, Onboarding list/detail — server-side `apiGet` / proxy to Nest where session and permissions allow.

**Gaps / placeholders / deferred (factual):**

- **Auth UX:** Staging-style JWT paste, not end-user Supabase Auth login (`PLAT-BIZ-API-PWA` / first-client gates in `deferred-scope-register.md`).
- **Onboarding create UI:** Blocked without organisation nodes; API still supports tenant-wide create.
- **Route protection:** No Next.js middleware forcing login on `/(app)/*`; reliance on empty/unavailable data + 401 on proxy.
- **Owner home copy:** Still states *“No live client environment or production rollout is implied.”* (`page.tsx`) — accurate to governance, confusing on Production URL.
- **Org visibility for test actor:** 0 nodes, 0 modules — limits exercising scope-bound forms outside onboarding API workarounds.
- **Offline / SW / install polish:** Manifest only; no service worker.
- **Industry depth:** Hospitality/Construction/F&B operational UIs largely read/write panels tied to APIs; many capabilities remain deferred per register (not claimed as complete here).

---

## 9. Issue register (P0–P3)

| ID | Priority | Summary | Evidence | Suggested smallest fix (not deployed) |
| -- | -------- | ------- | -------- | ----------------------------------- |
| P1-001 | **P1** | No production-ready login (Supabase Auth / session exchange); operators must paste HS256 JWT | `LoginForm.tsx`, browser login flow | Separate approved slice: Supabase Auth → server session exchange (out of IMPL-017 WP05 scope unless owner expands) |
| P1-002 | **P1** | **New onboarding draft** UI cannot submit when organisation node list is empty, despite API tenant-wide create | Browser `/onboarding/new`: disabled **Create draft**; proxy `POST` with `{scopeType:"tenant"}` **200** | `onboarding/new`: tenant-wide path when `listNodes()` empty (e.g. `scope={false}` + hidden `scopeType: tenant`) — **requires deploy** |
| P1-003 | **P1** | Unauthenticated users reach operational shells (`/`, `/onboarding`, …) with **200**; only data/proxy gated | `curl` **200** without cookies; no `middleware.ts` | Add middleware redirect to `/login` when session cookies missing on `/(app)` routes — **requires deploy** |
| P1-004 | **P1** | `ApiForm` always sends `scopeId` for scoped creates; breaks tenant-wide onboarding if scope selector added later | Proxy **400** with `scopeType: tenant` + `scopeId: <tenant>` | Omit `scopeId` when scope type is tenant-wide per API contract — **requires deploy** |
| P2-001 | **P2** | Limited test grants → widespread **Unavailable** / `permission_denied` panels (audit, org counts) | Owner workspace browser snapshot | Seed additional read grants for staging actors **or** document expected staging persona limitations (DB change vs docs only — owner choice) |
| P2-002 | **P2** | Render free tier cold start latency on first request after idle | Operational experience (not formally timed in this run) | Monitor; accept for staging or plan paid tier later (owner gate; not executed) |
| P2-003 | **P2** | No service worker / offline fallback | `sw.js` **404** | Deferred `PLAT-OFFLINE-SYNC` |
| P2-004 | **P2** | PWA manifest without icons / install UX | `manifest.ts` minimal fields | Add icons when branding slice approved |
| P3-001 | **P3** | Owner workspace historical placeholder copy on Production | `page.tsx` disclaimer | Copy update when owner authorises “production rollout” messaging |
| P3-002 | **P3** | No in-app tenant switcher (single tenant cookie) | Session design | Future multi-tenant UX |

**P0:** None identified in this pass (no cross-tenant data exposure via API; proxy rejects unauthenticated mutations; no secret leakage in sampled bundles).

---

## 10. Result matrix (mandatory checks)

| Area | Result | Key evidence |
| ---- | ------ | ------------ |
| Vercel Production config | **PASS** | Env key present; `dpl_G11g8qsniHoTJbC3imEwnys5K3Ht`; behavioural session **201** |
| PWA load / navigation | **PASS** | Browser desktop + mobile viewport |
| Login / session / logout | **PASS** (staging JWT procedure) / **FAIL** (product Auth) | P1-001 |
| Tenant isolation | **PASS** | A3 + browser session tenant cookie |
| Onboarding list/detail | **PASS** | Browser + authenticated HTML |
| Onboarding create UI | **FAIL** | P1-002 |
| Onboarding create integration | **PASS** | Proxy POST tenant scope |
| A2–A7 hosted assurance | **PASS** | Script stdout this session |
| Release 1 operator readiness | **FAIL** | P1-001, P1-002, P1-003 |

---

## 11. Release-readiness verdict

### **NOT READY**

**Rationale:** Production PWA is **wired to the live Render API** and core **browser ↔ Vercel ↔ Render** paths work for the approved **staging JWT** procedure, with **A2–A7** still **PASS**. Mandatory Release 1–style operator readiness is **not** met: there is **no real user authentication flow**, **onboarding cannot be started from the UI** for the tested actor, and **route-level access control** does not block unauthenticated navigation. Unresolved **P1** items remain.

**Not claimed:** IMPL-017 acceptance, R9 closure, WP01–WP04 record changes, or owner sign-off.

**Shortest path to re-verification (owner direction):**

1. Decide staging auth strategy for Production (keep JWT paste vs implement Supabase Auth bridge).  
2. Deploy minimal PWA fixes for **P1-002** and **P1-003** (and **P1-004** if tenant-wide scope is exposed in UI).  
3. Re-run this verification checklist + `hosted-assurance-a2-a7.mjs` after redeploy.

---

## 12. Commands (reproducible, no secrets)

```bash
# Production metadata
cd apps/web && npx vercel inspect https://bomi-murex.vercel.app
npx vercel env ls production

# PWA health
curl -sS https://bomi-murex.vercel.app/api/health

# Hosted assurance (JWT from local env only)
export BOMI_API_URL=https://bomi-gtxf.onrender.com
# load SUPABASE_JWT_SECRET etc. from .env.local
node scripts/hosted/hosted-assurance-a2-a7.mjs
```

**Related artefacts:** `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` (API assurance), `scripts/hosted/hosted-assurance-a2-a7.mjs`, `apps/web/src/lib/api.server.ts`, `apps/web/src/app/api/session/route.ts`, `apps/web/src/app/api/bomi/[...path]/route.ts`.