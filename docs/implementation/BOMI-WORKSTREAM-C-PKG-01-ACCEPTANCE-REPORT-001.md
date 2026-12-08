# BOMI — Workstream C-PKG-01 implementation and acceptance report 001

**Date:** 8 December 2026  
**Package:** Customer identity, session bridge, and tenant discovery (C-PKG-01)  
**Authority:** Owner approval G-C1, G-C3; G-C2 approved in principle (production env mutation **not** authorised); local Phase 4 authorisation.

---

## 1. Owner decisions recorded

| Gate | Status |
| ---- | ------ |
| **G-C1** | **APPROVED** — Workstream C plan + C-PKG-01 |
| **G-C3** | **APPROVED** — Provision-only linking; no org create, invites, auto-grants, email auto-match, registration, or membership side effects on login |
| **G-C2** | **APPROVED IN PRINCIPLE** — Intended Vercel/Supabase configuration only; **production/preview env changes await separate owner confirmation** |
| Local implementation | **AUTHORISED and delivered** (this report) |
| Push / deploy / hosted SQL | **Not authorised** — not performed |

See `docs/implementation/approval-register.md` for register rows.

---

## 2. Delivered scope

### 2.1 Backend (Nest API)

- `GET /api/v1/tenants` returns `{ tenantId, legalName }[]` from `bomi.authorised_tenant_labels(user_account_id)` — membership-scoped labels without selecting `bomi.tenant_id`.
- Valid Supabase JWT with **no** `user_accounts.supabase_user_id` mapping → **`403 account_not_provisioned`** (not silent account creation).
- Provision-only policy documented on `bomi.user_account_for_subject` — lookup only; login does not mutate identity rows.
- Operator HS256 path unchanged (`AuthGuard`, `POST /api/session`, assurance login).

**Files:** `authorised-session.ts`, `auth.controller.ts`, `authorised-request-runner.ts`, `packages/contracts` (`account_not_provisioned`), `database/functions/003_authorised_tenant_labels.sql`, `scripts/database/proposed/0018_authorised_tenant_labels.sql`.

### 2.2 Frontend (Next.js PWA)

- Customer login: tenant picker shows **`legalName`** (no UUID in primary UX).
- `/api/auth/customer/login` forwards API error codes (`account_not_provisioned`, tenant tamper).
- Registration UX: `registrationEnabled()` — login/register hide self-service when `BOMI_REGISTRATION_ENABLED` is not `true`.
- Session bridge unchanged: httpOnly cookies after `GET /api/v1/auth/session` validation.

**Files:** `CustomerLoginPanel.tsx`, `login/page.tsx`, `register/page.tsx`, `supabase-auth.server.ts`, `customer/login/route.ts`.

### 2.3 Database (reviewed, not hosted)

- New function `bomi.authorised_tenant_labels` added to reviewed disposable baseline (`reviewed-sql-baseline.mjs`, `run-core-api-isolation.mjs`, and related lists).
- **Hosted Supabase:** apply `scripts/database/proposed/0018_authorised_tenant_labels.sql` only when owner authorises migration.

---

## 3. Test evidence (local)

| Check | Command / artefact | Result |
| ----- | ------------------ | ------ |
| TypeScript | `pnpm typecheck` | **PASS** |
| Session + tenant discovery unit tests | `pnpm exec jest apps/server/src/infrastructure/database/authorised-session.spec.ts --runInBand` | **PASS** (10 tests) |
| Operator API regression (mock DB) | `pnpm exec jest apps/server/test/core-api.spec.ts --runInBand` | **PASS** (3 tests) |
| Customer journey Playwright | `cd apps/web && PLAYWRIGHT_CHROME=chrome pnpm test:e2e:customer-auth` | **PASS** (3 tests) |
| Proxy 401 without session | Included in customer-auth suite | **PASS** |
| Tenant refusal / session failure | Included in customer-auth suite | **PASS** |
| Business names in picker (no UUID) | Included in customer-auth suite | **PASS** |

**Playwright note:** On hosts without bundled Chromium (e.g. mac13), set `PLAYWRIGHT_CHROME=chrome` (same limitation as documented P1-003).

**Not run in this package (unchanged / deferred):**

- Hosted production/staging customer sign-in smoke (blocked on G-C2 env mutation + hosted SQL `0018`).
- `core-api-http-database.spec.ts` disposable PG full matrix (requires `DATABASE_URL_APP` + Docker).
- Operational PWA Playwright (`operational-pwa.spec.ts`) — excluded from default config; operator flow code path unchanged; `core-api.spec.ts` covers HTTP auth guard behaviour.

---

## 4. Acceptance criteria mapping

| # | Criterion | Status |
| - | --------- | ------ |
| 1 | Customer sign-in (connected journey locally) | **PASS** (mock Supabase + API E2E) |
| 2 | Unauthenticated `/api/bomi/*` → **401** | **PASS** |
| 3 | Tenant list = active memberships only | **PASS** (DB function + existing RLS) |
| 4 | Tenant tamper / unauthorised tenant → **403** | **PASS** (API + PWA + E2E) |
| 5 | Provision-only / idempotent identity | **PASS** (no login-side mutations; repeat login uses stable mapping) |
| 6 | Operator HS256 regression | **PASS** (`core-api.spec.ts`) |
| 7 | Automated customer journey | **PASS** (`test:e2e:customer-auth`) |
| 8 | Human-readable tenant selection | **PASS** |
| 9 | Registration disabled UX | **PASS** |

---

## 5. Unresolved limitations

1. **Not production-ready for customer Auth** until owner confirms G-C2 **environment mutation** checklist (`BOMI-WORKSTREAM-C-PKG-01-AUTHORISATION-GATE-001.md` §2.2) and runs hosted smoke on Vercel + Render + Supabase.
2. **Hosted SQL `0018`** required on Supabase before production API can return `legalName` (function missing on hosted DB until applied).
3. **Workstream B residuals** unchanged: R9, RES-1–8, P1-001 (prod env), workers, OTEL, evidence download UI, 900 s presign expiry test, GATE-STAGING, `authority_limits.enforcement=not_enforced`.
4. **JWKS** not implemented (IMPL-002 exception; HS256 only).
5. **Single-tenant auto-select** still skips picker when API returns one tenant (by design); multi-tenant shows names only.

---

## 6. Remaining owner actions

1. **G-C2 execution:** Confirm exact Vercel variables (`BOMI_API_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED=true`, keep `BOMI_REGISTRATION_ENABLED` off) and Supabase dashboard URLs; then apply to target environment(s).
2. **Hosted migration:** Authorise and apply `scripts/database/proposed/0018_authorised_tenant_labels.sql` on Supabase.
3. **Provisioning:** Ensure each customer user has `user_accounts.supabase_user_id` and `tenant_memberships` set administratively (no login-side automation).
4. **Hosted smoke:** Customer sign-in on Vercel against live Render API after steps 1–2.
5. **Git / deploy:** Authorise commit, push, and Vercel/Render deploy when satisfied with local evidence.

---

## 7. Operations not performed

| Operation | Performed? |
| --------- | ---------- |
| Production/preview Vercel env changes | **No** |
| Hosted Supabase SQL | **No** |
| Git commit / push / merge / deploy | **No** |
| Automatic org/membership/grant creation | **No** |

---

*C-PKG-01 local acceptance evidence package — ready for owner review before hosted configuration and deployment.*