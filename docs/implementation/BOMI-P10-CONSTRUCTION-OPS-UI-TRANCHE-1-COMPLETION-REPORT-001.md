# BOMI — P10 Construction ops UI (C1–C3 tranche 1) completion report

**Date:** 9 December 2026  
**Recommendation:** **ACCEPT** IMPL-013 Release 1 **HTTP + operational PWA tranche** for projects, sites, scope chain (WBS → work package → activity), field progress, verifications, and delays — subject to owner deploy and `construction.*` pilot grants. **P10-C4+ (BOQ/budgets, schedule baselines UI, procurement bridges)** remain **deferred** per `deferred-scope-register.md`.

---

## Scope delivered

| Capability | Detail |
| ---------- | ------ |
| **HTTP API** | `ConstructionController` — projects, sites, WBS nodes, work packages, activities, progress reports (`recordConstructionProgress`), verifications (`verifyConstructionProgress`), delays |
| **Operational reads** | `api/v1/operational/cons/*` (8 list routes) |
| **PWA** | `/construction` — Overview, Projects & sites, Field progress |
| **Permissions** | `construction_permission_grants` in `requirePermission` |
| **Pilot grants** | `scripts/database/hosted-operational-grants-industry.mjs` extended with construction module + seven codes (with F&B + hospitality) |

**Explicitly not in tranche 1:** schedule baseline recording (`construction.manage_schedule`), project authorisation UI, BOQ/budgets (C4), cost/procurement integrations (C5–C12).

**No schema migrations.**

---

## Verification

| Command | Result |
| ------- | ------ |
| `pnpm typecheck` | Run in CI / locally before deploy |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:cons-ops` | Mock PWA navigation |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:workstream-c-production` | **25 passed** (incl. `/construction`, `/construction/projects`, `/construction/field`), 1 skipped — 9 Dec 2026 |
| `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:cons-ops` | **1/1** |

---

## Deploy

Requires **Render** (API) and **Vercel** (PWA). Run industry grants script on hosted assurance tenant when `DATABASE_ADMIN_URL` is available.

---

## Governance

- `deferred-scope-register.md` — P10 C4–C12 unchanged.
- `implementation-register.md` — Workstream D / STEP-12 pointer updated.