# BOMI-IMPL-017 — WP05 Hosted Application Assurance Evidence 001

**Date:** 7 December 2026. **Status:** **IN PROGRESS** — DB seed and deploy tooling complete; **live API not deployed** in this session; **A2–A7 not PASS** until API URL + JWT are configured.

**Frontend (retained):** `https://bomi-murex.vercel.app/` — Vercel project `vincents-projects-634c172c/bomi`.  
**Database:** Supabase BOMI `wadhuazwjgyvdcfceunu` (onboarding head `ONBOARDING_THROUGH_0016`).

**Related:** `BOMI-IMPL-017-WP05-HOSTED-APPLICATION-DEPLOYMENT-PROPOSAL-001.md` (superseded for execution by owner 7 Dec “proceed” directive), `infrastructure/fly.toml`, `infrastructure/render.yaml`, `scripts/hosted/*`.

---

## 1. WP05 execution log (reproducible)

| Step | Command / action | Result | Notes |
| ---- | ---------------- | ------ | ----- |
| PWA health | `curl -sS https://bomi-murex.vercel.app/api/health` | **PASS** | `service: bomi-web` |
| Vercel env | `cd apps/web && npx vercel env ls production` | **GAP** | **No** `BOMI_API_URL` (or other vars) in production |
| `bomi_login` pooler | Hosted pooler rehearsal txn **6543** | **PASS** | `SUPABASE_POOLER_HOST=aws-0-eu-west-1.pooler.supabase.com`, `SUPABASE_POOLER_TENANT=wadhuazwjgyvdcfceunu`, `SUPABASE_POOLER_SSL_NO_VERIFY=1`, `BOMI_LOGIN_POOLER_PASSWORD` set via ops `ALTER ROLE` (password in root `.env.local` only) |
| Hosted staging seed | `set -a && . ./.env.local && set +a && SUPABASE_POOLER_SSL_NO_VERIFY=1 node scripts/database/hosted-staging-seed.mjs` | **PASS** | Synthetic tenants `aaaaaaaa-…` / `bbbbbbbb-…`; workflow grants via pooler `bomi_login` session |
| Nest build | `pnpm --filter @bomi/server... build` | **PASS** | — |
| Docker image | `docker build -f apps/server/Dockerfile -t bomi-server:staging .` | **IN PROGRESS / ENV-DEPENDENT** | Long build on maintainer machine; image required before Fly/Render deploy |
| Fly deploy | `scripts/hosted/deploy-fly-staging.sh` | **BLOCKED** | `fly auth whoami` — **no** `FLY_API_TOKEN` / interactive login in agent session |
| Render API | Blueprint `render.yaml` / `infrastructure/render.yaml` | **CONFIG FIXED** — deploy pending | Root cause: Dashboard **Root Directory** `apps/server` shrinks Docker context; blueprint now enforces repo root + `dockerContext: .`. See `infrastructure/RENDER-DOCKER-MONOREPO.md`. Agent has no `RENDER_API_KEY` for remote trigger. |
| JWT for Nest | Root `.env.local` `SUPABASE_JWT_SECRET` | **BLOCKED** | Empty — required for API boot + `scripts/hosted/hosted-assurance-a2-a7.mjs` (Dashboard → API → legacy HS256 JWT secret) |

---

## 2. Hosted assurance matrix (A2–A7)

Automation: `node scripts/hosted/hosted-assurance-a2-a7.mjs` with `BOMI_API_URL`, `SUPABASE_JWT_SECRET`, and seed UUID env (defaults match hosted seed).

| ID | Criterion | Status | Evidence |
| -- | --------- | ------ | -------- |
| A2 | Auth & session (401 without token; 200 `/api/v1/tenants` with test JWT) | **NOT EXECUTED** | No live `BOMI_API_URL` |
| A3 | Tenant isolation (cross-tenant 403/404) | **NOT EXECUTED** | Same |
| A4 | Onboarding list authorised | **NOT EXECUTED** | Same |
| A5 | Onboarding create (`scopeType: tenant`) | **NOT EXECUTED** | Same |
| A6 | API `/health` → `bomi-server` | **NOT EXECUTED** | Same |
| A7 | Unauthenticated onboarding rejected | **NOT EXECUTED** | Same |

**A1 / A8 / A9:** unchanged **PASS** — `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md`.

---

## 3. Configuration checklist (post-deploy)

### 3.1 API host (Fly **or** Render — $0 tier)

| Variable | Source |
| -------- | ------ |
| `DATABASE_URL_APP` | `scripts/hosted/print-staging-server-secrets-for-host.mjs` (transaction pooler **6543**, user `bomi_login.wadhuazwjgyvdcfceunu`) |
| `SUPABASE_JWT_*` | Root `.env.local` — **not** `DATABASE_ADMIN_URL` |
| `DATABASE_POOL_MAX` | `5` |
| `PORT` | `4000` |

**Fly:** `fly auth login` → `./scripts/hosted/deploy-fly-staging.sh`  
**Render:** Connect `github.com/vince13/BOMI` → Blueprint `infrastructure/render.yaml` → paste secrets from print script.

### 3.2 Vercel (`bomi` — do not create a second frontend)

```bash
cd apps/web
npx vercel env add BOMI_API_URL production   # public Nest base URL, no trailing slash
npx vercel --prod
```

### 3.3 Re-run assurance

```bash
cd /path/to/BOMI
set -a && . ./.env.local && set +a
export BOMI_API_URL=https://<api-host>
node scripts/hosted/hosted-assurance-a2-a7.mjs
```

Capture stdout in §2 table updates on PASS/FAIL.

---

## 4. Defects / blockers (factual)

| Blocker | Resolution |
| ------- | ---------- |
| Empty `SUPABASE_JWT_SECRET` | Owner adds legacy JWT secret to `.env.local` and API host env |
| No Fly/Render credentials in execution environment | Owner `fly auth login` or `FLY_API_TOKEN`, or Render dashboard blueprint + API key |
| Missing `BOMI_API_URL` on Vercel | Set after API deploy |

No paid tier requested. No C-18 recorded.

---

## 5. Package impact

**C-16** remains **PARTIAL** until §2 shows **PASS** for A2–A7 against live URLs. This artefact feeds `BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` rev.6+.