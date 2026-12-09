# BOMI — G-C5 deployment package (C-PKG-02 / C-PKG-03 / C-PKG-05)

**Prepared:** 9 December 2026. **Not executed** — awaits owner push/deploy approval.

## Scope included in this cutover

| Package | Local commit area | Production gap |
| ------- | ----------------- | -------------- |
| **C-PKG-02** | Entity pickers (onboarding, journals) | Vercel PWA |
| **C-PKG-03** | Workflow depth, delegation UI, catalogue read | Vercel PWA |
| **C-PKG-05** | Evidence library + presigned download UI | Vercel PWA |
| **C-PKG-06** | Reporting + finance reconciliation (`/reporting`, `/finance/reconciliation`) + `GET .../operational/reporting/*` | Vercel PWA + Render API if not on prod SHA |

Render API (`BOMI_API_URL`) already serves C-PKG-01; **no Render change required** for this package unless operational-read routes are behind an older deploy (verify `workflow-catalogue` + existing evidence download-intent on target SHA).

## Pre-deploy checklist

1. Local `main` includes `442d8d1` (C-PKG-05 baseline) and subsequent C-UX-4 / register commits.
2. `pnpm --filter @bomi/web build` **PASS** on deploy SHA.
3. Playwright: `test:e2e:operational`, `test:e2e:evidence`, `test:e2e:onboarding`, `test:e2e:reporting` regression on target branch.
4. **G-C4** hosted grants for assurance user if finance/procurement **write** must work in production (separate from this PWA-only cutover).

## Vercel (web)

- Deploy from **repo root** (not `apps/web` only).
- Env unchanged from C-PKG-01: `BOMI_API_URL`, `SUPABASE_*`, `BOMI_CUSTOMER_AUTH_ENABLED=true`.
- **No** `SUPABASE_SERVICE_ROLE_KEY` on Vercel.
- Smoke after deploy: customer login → `/evidence` download intent (R2 on API), `/workflow` delegation form, onboarding picker without UUID fields.

## Render (API)

- Only if current production SHA lacks C-PKG-03 `GET /api/v1/operational/permissions/workflow-catalogue`.
- R2 env vars remain server-only.

## Explicit non-actions

- No hosted SQL by agents.
- No production data migration in this package (UI + read routes only for C-PKG-03/05).
- C-UX-4 production write verification **blocked** until **G-C4** executed.

## Rollback

- Vercel: redeploy prior production deployment.
- Render: rollback to previous deploy SHA if catalogue route caused regression (low risk).