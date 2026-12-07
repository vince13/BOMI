# BOMI-IMPL-017 — WP05 Hosted Application Deployment Proposal 001

**Date:** 7 December 2026. **Status:** **PROPOSED — AWAITING OWNER DEPLOYMENT AUTHORISATION**  
**Scope:** Staging-only assurance for **C-16 A2–A7** (NestJS + PWA against hosted Supabase `wadhuazwjgyvdcfceunu`).  
**Boundary:** **$0 recurring infrastructure**; no paid trials, Pro tiers, subscriptions, or add-ons. **No production.** **No deploy** until this proposal is approved.

**Related:** `BOMI-IMPL-017-HOSTED-ASSURANCE-PLAN-001.md`, `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md`, hosted DB runbook (complete).

---

## 1. Summary recommendation

| Tier | Component | Proposed provider | Reuse existing? | Est. monthly |
| ---- | --------- | ----------------- | --------------- | ------------ |
| DB + Auth | Supabase | **Already provisioned** — project **BOMI** `wadhuazwjgyvdcfceunu` (Free) | **Yes** (this IMPL-017 project only) | **$0** |
| API | NestJS (`apps/server`) | **Render** — Free **Web Service** (Dockerfile) | **No** — dedicated BOMI staging service | **$0** |
| PWA | Next.js 15 (`apps/web`) | **Vercel** — **Hobby** | **No** — new project rooted at `apps/web`, not OkposiDigital | **$0** |

**Total estimated ongoing infrastructure (this proposal):** **$0/month**, subject to staying inside each vendor’s free allowances and **not** upgrading Supabase, Vercel, or Render.

**Not proposed:** Fly.io paid machines, Vercel Pro ($20), Supabase Pro ($25), R2 paid tier, Resend paid tier, custom domains (optional later), monitoring SaaS.

---

## 2. Rationale

| Decision | Reason |
| -------- | ------ |
| **Render (API)** | Repository already ships `apps/server/Dockerfile`; Free web tier supports Docker + HTTPS + EU region; suitable for low-traffic staging assurance. |
| **Vercel (PWA)** | ADR-001 targets Vercel for Next.js; **Hobby** satisfies **$0** and default `*.vercel.app` HTTPS for **non-production** assurance. ADR-001’s **Pro** requirement applies to **commercial production**, not this bounded staging gate — if owner requires Pro for policy reasons, that **breaks the $0 boundary** and must be a separate approval. |
| **Separate from OkposiDigital** | Org holds another Supabase project (`lmlodqvidnuatjesybrj`); BOMI staging must remain **isolated** (synthetic data, BOMI URLs only). |
| **Do not reuse OkposiDigital Vercel/Render** | Avoid cross-project secrets, URLs, and accidental production coupling. |

---

## 3. Services and resources

### 3.1 Render — NestJS API (staging)

| Item | Detail |
| ---- | ------ |
| Service type | **Web Service**, environment **staging** (naming only; Render has no hard staging flag) |
| Source | GitHub (or manual deploy from owner repo) — **deploy action not authorised in this document** |
| Build | Docker — repo root context, `apps/server/Dockerfile` |
| Region | **Frankfurt (EU)** if available; else **Ireland** (closest to Supabase `eu-west-1`) |
| Instance | **Free** (512 MB RAM, shared CPU) |
| Public URL | `https://<service-name>.onrender.com` (HTTPS automatic) |
| Health | `GET /api/v1/health` or existing health route |

**Free-tier limits / risks (Render):**

- Service **spins down** after ~15 minutes idle; **cold start** 30s+ on first request.
- **750 instance-hours/month** cap across free services (sufficient for assurance window if not left running 24/7 unnecessarily).
- No SLA; shared noisy neighbour.
- **Adequate for A2–A7** if tests tolerate cold start; document failures as **platform limitation** vs defect.

### 3.2 Vercel — Next.js PWA (staging)

| Item | Detail |
| ---- | ------ |
| Project root | `apps/web` |
| Framework | Next.js (detected) |
| Build | `pnpm install` + `pnpm build` (monorepo: set Vercel **root directory** `apps/web`, install from repo root per Vercel monorepo docs) |
| Plan | **Hobby** |
| URL | `https://<project>.vercel.app` (HTTPS automatic) |
| Server routes | `/api/bomi/*` proxy, `/api/session` — require `BOMI_API_URL` at **build and runtime** |

**Free-tier limits / risks (Vercel Hobby):**

- **Non-commercial** terms ([Hobby](https://vercel.com/docs/plans/hobby)) — acceptable for **internal staging assurance** only.
- Bandwidth / execution limits; unlikely exceeded for assurance runs.
- `NODE_ENV=production` enables `secure` cookies on session — **requires HTTPS** (satisfied by `*.vercel.app`).

### 3.3 Supabase (already live)

| Item | Detail |
| ---- | ------ |
| Project | `wadhuazwjgyvdcfceunu` |
| DB state | Baseline + onboarding applied; pooler rehearsal **PASS** |
| Auth | Supabase Auth enabled (platform default); JWT for API |
| **Do not** upgrade to Pro, enable PITR, or add paid compute |

---

## 4. Environment variables (no values in Git)

### 4.1 Render (NestJS server — secrets)

| Variable | Purpose |
| -------- | ------- |
| `DATABASE_URL_APP` | Request-path DB pool: **Supavisor transaction mode** (`6543`), user `bomi_login.wadhuazwjgyvdcfceunu`, SSL. Must support `BEGIN` / `SET LOCAL ROLE bomi_app` / transaction-local GUCs (validated on hosted pooler). **Not** the migration `postgres` URL. |
| `SUPABASE_JWT_SECRET` | Verify Bearer tokens (HS256 legacy path per `auth.guard.ts`) — from Supabase **Project Settings → API → JWT Secret** |
| `SUPABASE_JWT_ISSUER` | e.g. `https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1` |
| `SUPABASE_JWT_AUDIENCE` | Typically `authenticated` |
| `PORT` | `4000` (Render sets `PORT`; align Dockerfile) |
| `DATABASE_POOL_MAX` | Optional; default `10` — keep low on Free |
| `NODE_ENV` | `production` |

**Do not set on server:** `SUPABASE_SERVICE_ROLE_KEY` for tenant request paths; `DATABASE_ADMIN_URL` on the public API service (migration role stays local/CI only).

**Optional (deferred for onboarding A2–A7):** R2 variables — WP04 onboarding assurance is **metadata-only** for sources; live R2 byte proof remains **PLATFORM / deferred** unless a test explicitly requires upload.

### 4.2 Vercel (PWA — server env)

| Variable | Purpose |
| -------- | ------- |
| `BOMI_API_URL` | Public Nest base URL, e.g. `https://<render-service>.onrender.com` (no trailing slash) — used by `apps/web/src/lib/api.server.ts` |
| `NODE_ENV` | `production` when deployed |

**Do not expose to browser:** DB URLs, JWT secret, service role.

### 4.3 Assurance / Playwright (maintainer machine or CI, post-deploy)

| Variable | Purpose |
| -------- | ------- |
| `BOMI_API_URL` | Staging Nest URL for live API tests |
| `PLAYWRIGHT_BASE_URL` | Staging Vercel URL |
| Test JWT / Supabase test users | Created in Supabase Auth or signed test tokens matching `SUPABASE_JWT_SECRET` — **never commit** |

### 4.4 Local `.env.local` (maintainer)

Keep `DATABASE_ADMIN_URL` for migrations/backups only. Add **server-side** staging values in **Render/Vercel dashboards**, not necessarily in `.env.local`.

---

## 5. DNS, domain, HTTPS

| Item | Proposal |
| ---- | -------- |
| Custom domain | **None** for initial assurance — use platform subdomains |
| DNS | **None** required |
| HTTPS | **Automatic** on `*.onrender.com` and `*.vercel.app` |
| CORS / cookies | PWA calls Nest via server-side proxy (`/api/bomi/*`); browser same-origin to Vercel — session cookies on PWA origin |

---

## 6. Deployment authorisation request (owner)

**Requested approval (separate from AUTH-FREE DB work):**

| ID | Approval |
| -- | -------- |
| **AUTH-WP05-DEPLOY** | Create/configure **Render Free** web service + **Vercel Hobby** project for **BOMI staging only**, with env vars in §4, then allow assurance execution A2–A7 |

**Explicitly not requested:** Production, D Sams, git push, OkposiDigital project changes, Supabase paid upgrade.

**After approval, execution order:**

1. Configure `bomi_login` pooler password on Supabase (ops; not migration SQL) — mirror pooler rehearsal pattern.
2. Deploy Nest → verify `DATABASE_URL_APP` health + authorised session probe.
3. Deploy PWA with `BOMI_API_URL` → verify `/api/health` and sign-in flow against Supabase Auth test user.
4. Seed synthetic tenant/grants/workflow permissions for A-WP02-equivalent cases on **hosted DB** (disposable seed scripts or documented SQL — no production data).
5. Run assurance matrix A2–A7; capture logs to `BOMI-IMPL-017-WP05-HOSTED-ASSURANCE-EVIDENCE-001.md` (to be created on execution).
6. Playwright: new profile `playwright.onboarding.staging.config.ts` (create **only after** AUTH-WP05-DEPLOY) pointing at staging URLs.

---

## 7. Assurance mapping (A2–A7 preview)

| ID | Intent | Execution approach (post-deploy) |
| -- | ------ | ------------------------------ |
| A2 | Auth & session + pooler GUC path | Nest `/api/v1/tenants` + DB probe via integration test against staging URL |
| A3 | Tenant isolation | Two tenants; API + SQL probes |
| A4 | Reviewer permissions | WP02 matrix cases on staging DB grants |
| A5 | Submit/review workflow | API E2E submit → review |
| A6 | Concurrency / duplicates | Parallel PATCH / double-post |
| A7 | Audit / append-only | API + SQL read-only checks |

**Prerequisites not met until deploy:** live URLs, seeded grants, Supabase Auth test users.

---

## 8. Governance alignment

| Rule | Compliance |
| ---- | ---------- |
| $0 spend | Proposed stack is **$0** at published free tiers |
| WP01–WP04 | **Unchanged**; no migration SQL edits |
| R9 / RES / authority_limits | Remain **OPEN** |
| C-18 | **Not** signed by this proposal |

---

## 9. Owner decision form

```text
AUTH-WP05-DEPLOY — BOMI staging application hosting (Render Free API + Vercel Hobby PWA)
[ ] APPROVED   [ ] DEFERRED   [ ] REJECTED

If APPROVED, owner confirms:
- Render + Vercel free tiers acceptable for staging assurance only
- Supabase project wadhuazwjgyvdcfceunu remains Free (no upgrade)
- Maintainer may configure platform env vars and deploy from approved repo/branch

Signature / date: ___________
```