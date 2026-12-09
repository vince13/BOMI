# BOMI — P11-1b F&B dispatch & return (completion report)

**Date:** 9 December 2026  
**Recommendation:** **ACCEPT** narrow exposure of accepted `fb_dispatches` / `fb_returns` via IMPL-015-style POST paths and service PWA — subject to pilot policy (no stock/journal side effects).

## Delivered

| Layer | Change |
| ----- | ------ |
| Validation | `fbDispatchSchema`, `fbReturnSchema` |
| API | `POST .../food-and-beverage/dispatches`, `POST .../returns` |
| Operational reads | `fb/dispatches`, `fb/returns` |
| PWA | Service page tables + `ApiForm` when `record_dispatch` / `record_return` granted |
| G-INDUSTRY | +2 expected codes (`record_dispatch`, `record_return`); hosted grant script updated |

## Verification

- `pnpm typecheck` — pass  
- Mock `test:e2e:fb-ops` — permissions + dispatch POST mock extended  
- Hosted G-INDUSTRY — 20/22 until migration unrelated; FB +2 grants applied on run  

## Residuals

- No restock, reversal, or cancellation (pilot policy unchanged)  
- D Sams Gate A still excludes dispatch unless owner amends operating policy  