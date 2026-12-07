# BOMI-IMPL-017 — WP05 Hosted Application Assurance Evidence 001

**Date:** 7 December 2026. **Status:** **A2–A7 PASS** against live Render API; Vercel `BOMI_API_URL` still unset (frontend not wired to API).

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
| Render API | Service **BOMI** `https://bomi-gtxf.onrender.com` (`srv-dcbdslflk1mc73d6v2qg`) | **LIVE** | Deploy `dep-dcbg7aflot8c73bu5390` (2026-12-07 ~19:07 UTC) after `DATABASE_URL_APP` TLS fix (`uselibpqcompat=true` + `sslmode=require`). |
| JWT for Nest | Render env `SUPABASE_JWT_*` + root `.env.local` | **PASS** | HS256 verification; assurance script signs test JWTs locally. |
| TLS pool connect | `DATABASE_URL_APP` on Render | **PASS** | Prior 503 `database_not_configured` traced to `SELF_SIGNED_CERT_IN_CHAIN` under `sslmode=require`; resolved with `uselibpqcompat=true` (not `sslmode=no-verify`). |

---

## 2. Hosted assurance matrix (A2–A7)

Automation: `node scripts/hosted/hosted-assurance-a2-a7.mjs` with `BOMI_API_URL`, `SUPABASE_JWT_SECRET`, and seed UUID env (defaults match hosted seed).

| ID | Criterion | Status | Evidence |
| -- | --------- | ------ | -------- |
| A2 | Auth & session (401 without token; 200 `/api/v1/tenants` with test JWT) | **PASS** | `BOMI_API_URL=https://bomi-gtxf.onrender.com`; manual: 401 no auth, 200 + JSON array with JWT (`hosted-assurance-a2-a7.mjs` 2026-12-07) |
| A3 | Tenant isolation (cross-tenant 403/404) | **PASS** | Cross-tenant `legal-entities` 403/404; own tenant 200 (`hosted-assurance-a2-a7.mjs`) |
| A4 | Onboarding list authorised | **PASS** | `GET /api/v1/onboarding` 200, array (`hosted-assurance-a2-a7.mjs`) |
| A5 | Onboarding create (`scopeType: tenant`) | **PASS** | `POST /api/v1/onboarding` 201/200 (`hosted-assurance-a2-a7.mjs`) |
| A6 | API `/health` → `bomi-server` | **PASS** | `curl` 200 `{"status":"ok","service":"bomi-server",...}` |
| A7 | Unauthenticated onboarding rejected | **PASS** | `GET /api/v1/onboarding` without token → 401 (`hosted-assurance-a2-a7.mjs`) |

**A1 / A8 / A9:** unchanged **PASS** — `BOMI-IMPL-017-HOSTED-EXECUTION-EVIDENCE-001.md`.

---

## 3. Configuration checklist (post-deploy)

### 3.1 API host (Fly **or** Render — $0 tier)

| Variable | Source |
| -------- | ------ |
| `DATABASE_URL_APP` | `scripts/hosted/print-staging-server-secrets-for-host.mjs` (transaction pooler **6543**, user `bomi_login.wadhuazwjgyvdcfceunu`, `sslmode=require`, `uselibpqcompat=true`) |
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
| Missing `BOMI_API_URL` on Vercel | Set to `https://bomi-gtxf.onrender.com` and redeploy PWA (`npx vercel env add BOMI_API_URL production`) |

No paid tier requested. No C-18 recorded.

---

## 5. Package impact

**C-16** remains **PARTIAL** until §2 shows **PASS** for A2–A7 against live URLs. This artefact feeds `BOMI-IMPL-017-PACKAGE-CLOSURE-CONSOLIDATED-001.md` rev.6+.