# MB-WP07 — Coordinated staging release report

**Date (UTC):** 2026-12-30  
**Release commit (API = PWA):** `a8fd5990dbbe2e7d36c9ba4dfe8dcbabf1353618`  
**Branch:** `main` → `origin/main` (pushed)

---

## WP01 — Regression gate

| Check | Result |
|-------|--------|
| `pnpm test:multi-business-tranche3` | **40/40 pass** (pre-commit) |
| Playwright MB (`playwright.multi-business.config.ts`) | **2/2 pass** |
| `apps/server` typecheck + build | **pass** |
| `apps/web` typecheck + build | **pass** (fixed `no-extra-boolean-cast` in `WebsitePolicyPublishForm.tsx` — release blocker on branch base) |

---

## WP02 — Repository

- Staged **81 files** per MB-WP06A manifest; **excluded** `DSams Oven & Table/`, `zList/`, forms/slice4 `*.log`.
- **Push:** `262cfc0..a8fd599` on `https://github.com/vince13/BOMI.git`.

---

## Gate C — Backup (pre-migration)

| Field | Value |
|-------|--------|
| Project | BOMI staging Supabase (via `DATABASE_ADMIN_URL`) |
| File | `.local/backups/bomi-staging-pre-mb-0092-0094-0093-20261230T234242Z.dump` |
| SHA-256 | `75bed812ed5ecab976d0501460d9501c223b06fd1c84ca4117aa589dc942e194` |
| Restore list | `pg_restore -l` TOC to event triggers (OK) |
| Recovery point | Immediately before `0092` apply |

---

## WP03 — Hosted migrations (`0092 → 0094 → 0093`)

| Step | Result |
|------|--------|
| Pre-verify 0092 | **fail** (expected) — missing permissions/functions |
| Apply + verify 0092 | **pass** |
| Apply + verify 0094 | **pass** |
| Apply + verify 0093 | **pass** |
| `hosted-migration-ledger-review.mjs` | **pass** — `model_a_starter_self_grant_allowed`, scoped functions present |
| `db:verify-forms-0091` | **pass** |

**Note:** Disposable suite (`test:multi-business-tranche3`) exercises **local Docker** schema replay; post-migration staging API smoke: `GET /api/v1/auth/operating-contexts` → **401** (not 5xx).

---

## WP04 — Deployments

| Surface | ID / evidence | SHA match |
|---------|---------------|-----------|
| **Render API** (`bomi-gtxf.onrender.com`) | `dep-dcqpe46k1f9s739ap8a0` **live** | `GET /health/grant-routing` → `buildCommit` **a8fd599…** |
| **Vercel PWA** (`bomi-murex.vercel.app`) | `dpl_AUgAHyPkMiTWM1AAfQTirP8kbvbf` **Ready** (~5m post-push) | Git-connected deploy on `main` at same window |

| Smoke | Result |
|-------|--------|
| `GET /health` | **200** |
| `GET /api/health` (PWA) | **200** |
| `GET /businesses/add` | **307** → login (route present) |

**Manual staging acceptance** (owner/ops with session): operating-context switcher, Model A activation, inventory scoping, cross-tenant denials, desktop/mobile — **not automated in WP07**; Playwright covers local mock BFF only.

---

## WP05 — Acceptance summary

| Area | Status |
|------|--------|
| Schema + migration verifies | **Released** |
| API + PWA at release SHA | **Deployed** |
| Gate A residual SQL hardening | **Accepted** (unchanged) |
| Tranche 3.3 full PWA matrix | **Deferred** |
| Notification worker operating context | **Documented scope** — not blocking |

---

## Rollback

- **App:** Render `dep-dcqh943ncjis739cfp70` (prior live) + prior Vercel production deployment before `dpl_AUgAHyPkMiTWM1AAfQTirP8kbvbf`.
- **DB:** Restore from Gate C dump only.