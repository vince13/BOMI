# BOMI — P10-C4 commercial tranche 1 (completion report)

**Date:** 9 December 2026  
**Recommendation:** **ACCEPT** database + HTTP/PWA tranche for BOQ versions/lines and project budgets/lines — **after** owner applies `0017_construction_c4.sql` + `017_construction_c4_rls.sql` on hosted Postgres.

## Delivered

| Layer | Artifact |
| ----- | -------- |
| Migration | `database/migrations/0017_construction_c4.sql` (8 tables, permissions, trigger/function extensions) |
| RLS | `database/policies/017_construction_c4_rls.sql` |
| Permissions | `construction.manage_boq`, `construction.manage_budget` |
| API | `boq-versions`, `boq-lines`, `project-budgets`, `project-budget-lines` |
| PWA | `/construction/commercial` |
| G-INDUSTRY | +2 construction codes in expected set (22 total) |

## Verification (local)

- `pnpm typecheck` — pass  
- `pnpm test:construction-c4-disposable` — **pass** (BOQ versioning/lines, project budget/lines, tenant denial without grants; disposable Postgres only)  
- Mock `test:e2e:cons-ops` — commercial read paths stubbed  
- Production spec — journey row for `/construction/commercial`  

**Hosted / production:** C4 DDL and RLS **not** applied in this engineering tranche; commercial HTTP routes require hosted migration before live verification.

## Owner actions

1. Apply migrations `0017` + policies `017` on Supabase (Render API deploy follows).  
2. Re-run `hosted-operational-grants-industry.mjs` (construction BOQ/budget grants).  
3. Deploy web + API; run production E2E (27 journeys).  

## Residuals (deferred)

- Rate build-up / estimate **HTTP** forms (tables exist; no tranche-1 POST routes)  
- C5–C12, schedule baseline UI, finance citation workflows  