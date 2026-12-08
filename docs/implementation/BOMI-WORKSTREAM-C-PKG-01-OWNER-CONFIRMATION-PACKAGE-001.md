# BOMI — C-PKG-01 owner confirmation package 001

**Date:** 8 December 2026 (revision 002)  
**Purpose:** Owner review before **G-C2 execution** (production environment mutation) and **hosted SQL 0018**.  
**Gate status:** Unchanged — **G-C2 execution not approved** (`BOMI-WORKSTREAM-C-PKG-01-AUTHORISATION-GATE-001.md`).  
**Does not:** Record G-C2 execution approval, change env vars, run hosted SQL, commit, push, or deploy.

**Companion:** Local implementation — `BOMI-WORKSTREAM-C-PKG-01-ACCEPTANCE-REPORT-001.md`.

---

## A. G-C2 production environment change checklist

### A.1 Scope and ordering

| Step | System | Action | Requires redeploy? |
| ---- | ------ | ------ | ------------------- |
| 1 | **Supabase** | Apply `0018_authorised_tenant_labels.sql` (owner-authorised SQL only) | No |
| 2 | **Render** | Deploy API build that calls `bomi.authorised_tenant_labels` (when git/deploy authorised) | Yes |
| 3 | **Vercel** | Set production env vars below; redeploy PWA | Yes |
| 4 | **Supabase Auth** | Confirm dashboard URL settings | No |
| 5 | **JWT compatibility** | Owner verifies §A.5 **before** customer cutover | No code change in this slice |
| 6 | **Smoke** | §A.6 verification (hosted) | — |

---

### A.2 Vercel — production (`https://bomi-murex.vercel.app`)

#### Supabase API keys (classification)

| Key (Supabase dashboard) | Supabase classification | BOMI G-C2 rule |
| ------------------------ | ------------------------ | -------------- |
| **anon** (`SUPABASE_ANON_KEY`) | **Publishable** (designed for client-side use with RLS) | **Required** on Vercel for server-side password grant. **This deployment keeps it server-only** (Route Handlers) — not `NEXT_PUBLIC_*`. |
| **service_role** | **Secret** (bypasses RLS) | **Must never** be set on Vercel, Render public env, or in git. **Out of scope** for C-PKG-01. |

#### Environment variables

| Variable | Classification | Required value / rule | If wrong |
| -------- | -------------- | --------------------- | -------- |
| `BOMI_API_URL` | Server-only | `https://bomi-gtxf.onrender.com` | Session/API failures |
| `SUPABASE_URL` | Server-only | `https://wadhuazwjgyvdcfceunu.supabase.co` | Password grant fails |
| `SUPABASE_ANON_KEY` | **Publishable key**, stored server-only in this architecture | Dashboard → **Project Settings → API → anon public** | Customer auth disabled or grant errors |
| `BOMI_CUSTOMER_AUTH_ENABLED` | Server-only | `true` | **503** `customer_auth_disabled` |
| `BOMI_REGISTRATION_ENABLED` | Server-only | Unset or `false` | G-C3 |

**Must not set:** `NEXT_PUBLIC_SUPABASE_*` (would ship publishable key into the browser bundle).  
**Must not set:** `SUPABASE_SERVICE_ROLE_KEY` or any service-role alias.

---

### A.3 Supabase Auth — dashboard (project `wadhuazwjgyvdcfceunu`)

| Setting | Production target | Notes |
| ------- | ----------------- | ----- |
| **Site URL** | `https://bomi-murex.vercel.app` | |
| **Redirect URLs** | PWA origin(s) | Password grant is server-side today; URLs still required for Auth hygiene |
| **Email confirmation** | Unchanged owner policy | Affects password grant if enforced |
| **Sign-ups** | No change required | PWA registration remains off (G-C3) |

---

### A.4 Render — Nest API (`https://bomi-gtxf.onrender.com`)

| Variable | Classification | G-C2 action |
| -------- | -------------- | ----------- |
| `SUPABASE_JWT_SECRET` | **Secret** | **Verify present and consistent** with Supabase **legacy JWT secret** *only if* §A.5 confirms **HS256** tokens (see below). **Do not rotate** as part of G-C2. |
| `SUPABASE_JWT_ISSUER` | Config | Verify `https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1` |
| `SUPABASE_JWT_AUDIENCE` | Config | Verify `authenticated` (application default) |
| `DATABASE_URL_APP`, `R2_*` | Secrets | No change for G-C2 |

Customer access tokens are verified by the same `AuthGuard` → `verifySupabaseAccessToken` path as operator Bearer tokens.

---

### A.5 JWT signing algorithm — repository evidence and owner verification

#### A.5.1 What the deployed NestJS verifier supports (evidence from repo)

| Evidence | Finding |
| -------- | ------- |
| `apps/server/src/infrastructure/auth/verify-supabase-jwt.ts` | Accepts **`alg: "HS256"` only**; verifies HMAC-SHA256 with `SUPABASE_JWT_SECRET`; checks `iss`, `aud` (incl. array), `exp`, optional `nbf`, UUID `sub`. |
| Same file (comments) | **No JWKS**; **does not** accept RS256/ES256. |
| `verify-supabase-jwt.spec.ts` | Explicitly **rejects** `RS256`, `HS384`, `none`. |
| `apps/server/src/infrastructure/authentication/auth.guard.ts` | All `/api/v1/*` Bearer traffic uses the above verifier. |

**Conclusion (code):** Production API behaviour is **HS256 + shared secret** only. There is **no** asymmetric/JWKS path in the accepted codebase.

#### A.5.2 What is **not** evidenced in this repository

| Item | Status |
| ---- | ------ |
| Live Supabase project **JWT Signing Keys** mode (legacy secret vs asymmetric) | **Owner must verify** in Supabase dashboard |
| `alg` header on **Supabase-issued** access tokens after password grant | **Owner must verify** (see A.5.3) |
| Whether production Render `SUPABASE_JWT_SECRET` matches the signing material Supabase uses for those tokens | **Owner must verify** — **do not assume**; **do not rotate** unless a separate owner decision documents mismatch |

Historical production checks used **locally minted HS256** JWTs for operator assurance (`hosted-assurance-a2-a7`, runbook). That proves the **verifier accepts HS256** when the secret aligns; it **does not** prove Supabase Auth currently issues HS256 tokens for customer password grant.

#### A.5.3 Owner verification procedure (no secrets in logs or git)

1. In Supabase **Project Settings → API**, note whether the project uses the **JWT secret (legacy)** and/or **JWT Signing Keys** (asymmetric).  
2. After a **test** password grant (staging or post-G-C2), take the **access_token** only.  
3. Decode the JWT **header** (first segment, base64url) — confirm `alg` is **`HS256`**.  
   - If `alg` is **ES256**, **RS256**, or other → customer sign-in will **fail** (**401**) on Nest until a separate JWKS implementation and owner decision (ADR-004 / IMPL-002 #3). **G-C2 env changes alone do not fix this.**  
4. If and only if `alg` is **HS256**, confirm Render `SUPABASE_JWT_ISSUER` / `SUPABASE_JWT_AUDIENCE` match token `iss` / `aud` and that verification succeeds on `GET /api/v1/tenants` (**200**).  
5. **Do not** recommend or perform JWT secret rotation in this package; treat mismatch as a **stop** and a separate change window.

---

### A.6 Verification steps (hosted — after owner executes G-C2)

**Pre-check:**

1. `/login` — customer auth off or disabled UI.  
2. `GET …/health` — **200**.  
3. Operator assurance path per existing runbook — regression.  
4. §A.5 JWT `alg` check — **complete or explicitly waived** with documented risk.

**Post-check Vercel:** Redeploy → customer login enabled → provisioned user → legal names in picker → workspace + authenticated proxy → unauthenticated proxy **401**.

**Post-check API:** Valid Supabase JWT → `GET /api/v1/tenants` **200** with `legalName`; invalid → **401**; unmapped `sub` → **403** `account_not_provisioned`; wrong tenant → **403**.

---

### A.7 Rollback and impact

| Layer | Rollback |
| ----- | -------- |
| Vercel | `BOMI_CUSTOMER_AUTH_ENABLED=false` + redeploy |
| SQL 0018 | Drop function only after API no longer depends on it |
| Render | Prior deploy when authorised |

**Impact:** Enables customer email sign-in (server-mediated anon publishable key); operators unchanged if JWT mode compatible. **Incompatible JWT `alg`** → customer **401** while operator minted HS256 may still work — cutover blocked until algorithm alignment.

---

## B. SQL review — `scripts/database/proposed/0018_authorised_tenant_labels.sql`

### B.1 Complete SQL definition (review evidence)

```sql
-- C-PKG-01: authorised tenant discovery labels (hosted apply when owner authorises migration).
-- Keep in sync with database/functions/003_authorised_tenant_labels.sql

CREATE OR REPLACE FUNCTION bomi.authorised_tenant_labels(p_user_account_id uuid)
RETURNS TABLE(tenant_id uuid, legal_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT t.id, t.legal_name
  FROM public.tenant_memberships AS m
  INNER JOIN public.tenants AS t ON t.id = m.tenant_id
  WHERE m.user_account_id = p_user_account_id
    AND m.status = 'active'
    AND t.status = 'active'
  ORDER BY t.legal_name ASC, t.id ASC
$$;

REVOKE ALL ON FUNCTION bomi.authorised_tenant_labels(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.authorised_tenant_labels(uuid) TO bomi_app;
```

---

### B.2 Statement-by-statement review

| Fragment | Review |
| -------- | ------ |
| `CREATE OR REPLACE FUNCTION bomi.authorised_tenant_labels(p_user_account_id uuid)` | New capability in schema `bomi`; single uuid parameter (account id, not JWT). |
| `RETURNS TABLE(tenant_id uuid, legal_name text)` | Read-only projection; no writes. |
| `LANGUAGE sql` | One static SQL body. |
| `STABLE` | No side effects; consistent within scan. |
| `SECURITY DEFINER` | **Explicit** — runs as **function owner**, not invoker. Required because `tenants` RLS requires `bomi.current_tenant_id()` during normal invoker reads. |
| `SET search_path = pg_catalog` | Hardening; body uses **`public.tenant_memberships`**, **`public.tenants`** fully qualified. |
| `INNER JOIN` + `WHERE` | Membership filter: parameter account, **active** membership, **active** tenant. |
| `ORDER BY` | Deterministic ordering for UI. |
| `REVOKE ALL … FROM PUBLIC` | Default deny execute. |
| `GRANT EXECUTE … TO bomi_app` | Only application role may invoke (same pattern as `user_account_for_subject`). |

**Function ownership (expected):** On apply, owner is the **migration principal** (typically `postgres` in SQL Editor), matching `002_subject_identity.sql` (“owner stays the migration role”). Post-flight must confirm owner is **not** `PUBLIC` / `bomi_app`.

**SECURITY INVOKER** not used: under invoker, `tenants_member_select` blocks label reads until tenant is selected.

---

### B.3 API chain — JWT `sub` to `p_user_account_id` (no client input)

| Step | Component | Behaviour |
| ---- | --------- | --------- |
| 1 | `AuthGuard` | Requires `Authorization: Bearer`; `verifySupabaseAccessToken` → verified `sub` or **401**. |
| 2 | `listAuthorisedTenants` | `user_account_for_subject(verified.sub)` → `user_account_id` or **403** `account_not_provisioned`. |
| 3 | SQL bind | `authorised_tenant_labels($1)` with **`$1 = user_account_id` from step 2 only** — no query/body parameter. |
| 4 | HTTP response | `AuthController.tenants` returns mapped rows to client. |
| 5 | Protected routes | `openAuthorisedSession` + `resolveAuthorisedTenant` + `x-tenant-id` unchanged for domain APIs. |

Reference: `apps/server/src/infrastructure/database/authorised-session.ts` (`listAuthorisedTenants`).

---

### B.4 RLS interaction and disclosure

| Table | Invoker RLS | Under DEFINER |
| ----- | ----------- | ------------- |
| `tenant_memberships` | Self via `bomi.current_user_account_id()` | Filtered by **`p_user_account_id`** |
| `tenants` | Member + `current_tenant_id()` | Join only to filtered memberships |

**Non-members:** Cannot obtain labels for tenants they do not belong to **when the API passes the mapped account id**. Passing another account’s UUID would require calling the function with that id — **no HTTP path**; residual risk is compromised `bomi_app` session (same class as other DEFINER helpers).

**Tenant authorisation for mutations:** **Not bypassed.**

---

### B.5 Idempotency and rollback

- **Idempotent apply:** `CREATE OR REPLACE`; read-only function.  
- **Rollback:** `DROP FUNCTION bomi.authorised_tenant_labels(uuid);` after API rollback or forward fix.

---

### B.6 Pre-flight SQL verification

```sql
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels';

SELECT rolname FROM pg_roles WHERE rolname IN ('bomi_app', 'bomi_login');

SELECT p.proname, p.prosecdef
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'bomi' AND p.proname = 'user_account_for_subject';
```

---

### B.7 Post-flight SQL verification (definition, owner, privileges, behaviour)

```sql
-- Definition and SECURITY DEFINER flag
SELECT
  n.nspname AS schema,
  p.proname,
  pg_get_userbyid(p.proowner) AS function_owner,
  p.prosecdef AS security_definer,
  p.provolatile AS volatility,
  pg_get_function_identity_arguments(p.oid) AS args
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels';

-- Effective EXECUTE for application role (catalog ACL)
SELECT
  has_function_privilege('bomi_app', 'bomi.authorised_tenant_labels(uuid)', 'EXECUTE') AS bomi_app_can_execute,
  has_function_privilege('PUBLIC', 'bomi.authorised_tenant_labels(uuid)', 'EXECUTE') AS public_can_execute;

-- information_schema view (grantee names)
SELECT grantee, privilege_type
FROM information_schema.routine_privileges
WHERE specific_schema = 'bomi' AND routine_name = 'authorised_tenant_labels';

-- Optional: full stored definition (compare to §B.1)
SELECT pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'bomi' AND p.proname = 'authorised_tenant_labels';

-- Behaviour: replace UUID with provisioned test user_account id only
SELECT tenant_id, legal_name
FROM bomi.authorised_tenant_labels('00000000-0000-4000-8000-000000000000'::uuid);
```

**Expected post-flight:**

- `security_definer` = **true**; `volatility` = **`s`** (stable).  
- `function_owner` = migration/superuser role (e.g. `postgres`), **not** `bomi_app`.  
- `bomi_app_can_execute` = **true**; `public_can_execute` = **false**.  
- `pg_get_functiondef` matches §B.1 (`search_path`, `public.` qualifications, `SECURITY DEFINER`).

**Application post-flight:** `GET /api/v1/tenants` with a Supabase-issued JWT (HS256-compatible per §A.5) returns `legalName`.

---

## C. Local test evidence and hosted-only tests

### C.1 Confirmed locally (see acceptance report)

| Evidence | Result |
| -------- | ------ |
| `pnpm typecheck` | PASS |
| `jest authorised-session.spec.ts` | PASS (10) |
| `jest core-api.spec.ts` | PASS (3) |
| `jest verify-supabase-jwt.spec.ts` | HS256 accept / RS256 reject (unit) |
| `PLAYWRIGHT_CHROME=chrome pnpm test:e2e:customer-auth` | PASS (3) |

### C.2 Requires hosted owner verification

| Item | Why |
| ---- | --- |
| Supabase token `alg` after real password grant | §A.5.3 |
| Render `SUPABASE_JWT_*` alignment with **Supabase-issued** tokens | Not provable from repo alone |
| SQL 0018 owner + ACL post-flight | §B.7 on hosted DB |
| Production customer E2E | G-C2 + 0018 + deploy + provisioned user |
| `GET /api/v1/tenants` + `legalName` on live API | 0018 + deploy |
| Cross-tenant **403** on live stack | Live memberships |

---

## D. Outstanding owner decisions (gate unchanged)

| # | Decision | Status |
| - | -------- | ------ |
| 1 | **G-C2 execution** | **NOT APPROVED** — apply §A after explicit authorisation |
| 2 | **JWT `alg` compatibility** | **OWNER VERIFY** §A.5.3 before customer cutover |
| 3 | **Hosted SQL 0018** | **AWAITING** apply authorisation |
| 4 | Provision test customer | **AWAITING** |
| 5 | Git / push / deploy | **AWAITING** |
| 6 | C-PKG-01 hosted sign-off | **AWAITING** |
| 7 | Evidence milestone / B handover | **AWAITING** |
| 8 | `BOMI_REGISTRATION_ENABLED` | **Keep off** (G-C3) |

---

*Revision 002: anon key classification, JWT evidence, full SQL, owner/privilege post-flight. No G-C2 execution recorded.*