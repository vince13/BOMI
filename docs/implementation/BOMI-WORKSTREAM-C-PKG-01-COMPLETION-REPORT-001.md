# BOMI — Workstream C-PKG-01 completion report 001

**Date:** 9 December 2026 (UTC).  
**Package:** C-PKG-01 — customer Supabase Auth, tenant discovery, provision-only identity.  
**Repository HEAD:** `f393fc896dd105f3090fee1350eb82aee726d8a4` (`main`).  
**Render API (live):** `f393fc896dd105f3090fee1350eb82aee726d8a4` — https://bomi-gtxf.onrender.com  
**Vercel PWA (production):** https://bomi-murex.vercel.app — deployment Ready (G-C2 env applied).

## Executive recommendation

**C-PKG-01 is production-complete** against the mandate definition of done.

A provisioned customer can sign in on production, receive a Supabase **ES256** session, discover an authorised business by **legal name**, establish a BOMI session, and use authenticated APIs. Unauthenticated, unprovisioned, and cross-tenant access are rejected. Registration remains disabled. Operator assurance **A2–A7** remains **PASS**.

**Residual (non-blocking):** Supabase Auth **Site URL / redirect URL** list was not exported via CLI (local `config.toml` absent); production password grant and PWA login succeed on `bomi-murex.vercel.app`, which is the operational cutover target. Dashboard hygiene should still be reviewed when convenient.

---

## 1. Implementation summary (unchanged baseline — `f393fc8`)

Customer auth (server-mediated anon key), `POST /api/auth/customer/login`, tenant labels via SQL **0018**, provision-only **403** `account_not_provisioned`, dual **HS256 + JWKS (ES256)** verification (ADR-004). Operator path preserved.

**Cutover tooling (workspace, may be uncommitted on `main`):** `verify-cpkg01-env.mjs`, `sync-supabase-keys-from-cli.mjs`, `run-cpkg01-production-cutover.mjs`, `c-pkg-01-production-acceptance-api.mjs`, `customer-auth-production.spec.ts`.

---

## 2. Environment changes (verified production)

| System | Change | Evidence |
| ------ | ------ | -------- |
| **PostgreSQL** | `0018_authorised_tenant_labels` | `hosted-0018-preflight-postflight.mjs postflight` → `security_definer`, `bomi_app_execute` |
| **Render** | C-PKG-01 API live | Deploy `f393fc8`; no G-C2 secret rotation |
| **Vercel production** | `BOMI_API_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED=true` | `vercel env ls production` (names only); **no** `SUPABASE_SERVICE_ROLE_KEY` |
| **Supabase Auth** | Provisioned test user in `auth.users` | `hosted-auth-state-inspect.mjs`: 1 user; password grant **200**, token **ES256**, `/api/v1/tenants` **200** |
| **Secrets** | Root `.env.local` only | Service role used for local provisioning scripts only |

---

## 3. JWT evidence

| Check | Result |
| ----- | ------ |
| Hosted JWKS | **ES256** only |
| Customer password-grant `access_token` `alg` | **ES256** (`c-pkg-01-jwt-es256-verify.mjs`) |
| `GET /api/v1/tenants` with customer token | **200**, `legalName` present, `tenant_count: 1` |
| Operator HS256 mint path | **A2–A7 PASS** (regression) |

---

## 4. Production acceptance matrix

| # | Criterion | Result | Evidence |
| - | --------- | ------ | -------- |
| 1 | Production login, customer enabled | **PASS** | Playwright `production login enables customer panel` |
| 2 | Provisioned sign-in | **PASS** | Playwright session + httpOnly cookies |
| 3 | Supabase session | **PASS** | ES256 verify script |
| 4 | Named tenant discovery | **PASS** | Single-tenant auto-session; API `legalName` |
| 5 | Workspace / authenticated proxy | **PASS** | Playwright `effective-permissions` not **401** |
| 6 | Unauthenticated proxy | **PASS** | Playwright + API script **401** |
| 7 | Unprovisioned account | **PASS** | `c-pkg-01-production-acceptance-api.mjs` → **403** `account_not_provisioned` |
| 8 | Cross-tenant / unauthorised tenant | **PASS** | API script → **403** wrong `tenantId` `bbbbbbbb-…` |
| 9 | Registration disabled | **PASS** | Playwright `/register` copy |
| 10 | Operator A2–A7 | **PASS** | `hosted-assurance-a2-a7.mjs` |

---

## 5. Test commands and totals

| Suite | Command | Result |
| ----- | ------- | ------ |
| Env gate | `node scripts/hosted/verify-cpkg01-env.mjs` | **ok: true** |
| ES256 API | `node scripts/hosted/c-pkg-01-jwt-es256-verify.mjs` | **PASS** |
| Production API acceptance | `node scripts/hosted/c-pkg-01-production-acceptance-api.mjs` | **PASS** (3 checks) |
| Operator assurance | `node scripts/hosted/hosted-assurance-a2-a7.mjs` | **7/7 PASS** |
| Production browser | `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:customer-auth-production` | **4 passed**, **1 skipped** (optional `BOMI_CUSTOMER_UNPROVISIONED_*` — covered by API script) |
| SQL 0018 postflight | `node scripts/database/hosted-0018-preflight-postflight.mjs postflight` | **PASS** |

---

## 6. Provisioning

| Item | Value |
| ---- | ----- |
| Process | `provision-cpkg01-customer.mjs` (admin Auth user + `user_accounts` + `tenant_memberships`) |
| Test principal | `bomi-cpkg01-acceptance@hosted.acceptance` (email only — password not recorded) |
| Tenant | `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` (assurance tenant A) |
| Operator mapping | Unchanged (`66666666…` / `55555555…`) |

---

## 7. Registers

| Register | Update |
| -------- | ------ |
| `approval-register.md` | G-C2 **applied** on Vercel production; C-PKG-01 **production acceptance complete** |
| `implementation-register.md` | C-PKG-01 customer path **live** on Vercel + Render + hosted DB |
| `deferred-scope-register.md` | Customer Auth (P1-001) **unblocked** for C-PKG-01 scope |
| `BOMI-WORKSTREAM-C-PKG-01-AUTHORISATION-GATE-001.md` | Gate satisfied for customer production path |

**Not closed:** R9, RES-1–8, unrelated Workstream B residuals, `authority_limits.enforcement=not_enforced`.

---

## 8. Distinction: verified production vs local

| Claim | Class |
| ----- | ----- |
| Vercel login, session, proxy, registration UI | **Verified production** |
| ES256 tenants API, unprovisioned/cross-tenant via production Route Handler | **Verified production** |
| A2–A7, SQL 0018 postflight | **Verified production** |
| Mock Playwright `customer-auth-pwa` (3 tests) | **Local mock** (regression only) |

---

## 9. Administrative closure (9 December 2026)

| Action | Status |
| ------ | ------ |
| Production acceptance | **COMPLETE** (§4–§5) |
| Registers reconciled | `approval-register.md`, `implementation-register.md`, `deferred-scope-register.md`, auth gate |
| Git | Closure artefacts committed on `main` (cutover scripts, production Playwright, docs); **no push** by default |
| **Follow-up (non-blocking)** | Owner/dashboard: confirm Supabase **Site URL** `https://bomi-murex.vercel.app` and redirect URLs; customer journey already verified |

**Programme residuals unchanged:** R9, RES-1–8, Workstream B open items (workers, OTEL, grants, whole-B acceptance).

---

*End of report — **C-PKG-01: CLOSED (engineering)** — recommend owner sign-off on §4 acceptance matrix.*