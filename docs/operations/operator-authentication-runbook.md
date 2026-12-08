# Operator authentication runbook (ADR-004 interim)

**Status:** Authoritative interim procedure (8 December 2026).  
**Direction:** **HS256** shared-secret verification in NestJS (`apps/server/src/infrastructure/auth/verify-supabase-jwt.ts`). **JWKS / asymmetric migration is out of scope** until a separately justified owner decision.

BOMI does not yet ship Supabase Auth sign-up UI. Operators and assurance testers use a **short-lived HS256 JWT** whose `sub` maps to an existing `user_accounts.supabase_user_id`, plus an **active tenant membership**.

---

## 1. Prerequisites

| Item | Where |
| ---- | ----- |
| Nest API base URL | `BOMI_API_URL` (e.g. Render staging/production) |
| PWA URL | Vercel deployment |
| JWT secret (server-only) | `SUPABASE_JWT_SECRET` on API host — **never** in the browser bundle |
| Issuer / audience | `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE` (default `authenticated`) |
| Test subject + tenant | Seed UUIDs in hosted assurance docs or tenant onboarding evidence |

---

## 2. Mint a token (local operator workstation)

From the repository root, with secrets loaded from a **gitignored** env file (e.g. `.env.local`):

```bash
export $(grep -v '^#' .env.local | xargs) 2>/dev/null || true
node scripts/hosted/mint-operator-hs256-jwt.mjs 33333333-3333-4333-8333-333333333333
```

Copy the single-line `token=` value. Note `exp_utc` — **expired tokens produce 401** on `/api/v1/tenants` and `/api/v1/auth/session` (not an integration defect).

Default TTL: 3600 seconds (`JWT_TTL_SECONDS` override).

---

## 3. Sign in to the PWA

1. Open `/login` on the PWA host.
2. Enter the **authorised tenant UUID** (must appear in `GET /api/v1/tenants` for that subject).
3. Paste the **Bearer access token** (password field).
4. Submit — the PWA calls `POST /api/session`, which verifies tenants + session server-side and sets **httpOnly** cookies (`bomi_access_token`, `bomi_tenant_id`).

Operational routes under the app shell require these cookies (middleware, Workstream A).

---

## 4. API assurance without the PWA

```bash
node scripts/hosted/workstream-a-http-evidence.mjs
```

This runs hosted assurance **A2–A7** (auth, tenant isolation, onboarding, health). Requires `BOMI_API_URL` and `SUPABASE_JWT_SECRET`.

---

## 5. Rotation and failure modes

| Symptom | Likely cause | Action |
| ------- | ------------- | ------ |
| 401 on session / tenants | Expired JWT, wrong secret, issuer, or audience | Mint fresh token; confirm API env matches mint env |
| 403 tenant_not_authorised | Subject not a member of tenant | Use tenant from `GET /api/v1/tenants` |
| 503 on API | Missing JWT config on server | Fix Render env; redeploy — not a client issue |
| PWA redirect loop to login | Cookies blocked or wrong host | Same-site cookies; use HTTPS in production |

When rotating `SUPABASE_JWT_SECRET`, update **Render (API)** and **every minting workstation** in the same change window. Document rotation in operations log.

---

## 6. Security boundaries (unchanged)

- BOMI permissions and RLS remain authoritative; the JWT only proves identity (`sub`).
- **RES-1** applies while `bomi_app` session GUC impersonation is used server-side.
- This runbook does **not** approve production go-live, D Sams Gate B, or closure of **R9** / **RES-2** (R2 bytes).

---

## 7. Future path (not approved)

Supabase Auth UI + optional JWKS verification remains a **separate** owner decision. Do not enable asymmetric JWT verification in code without that decision.