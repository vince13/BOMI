# BOMI — P10-C4 scope confirmation (BOQ, estimation, project budgets)

**Status:** **CONFIRMED** (9 December 2026 — owner proceed with programme sequence)  
**Authority:** P10 approved 29 November 2026; IMPL-013 Release 1 accepted **C1–C3** only; C1–C3 ops HTTP/PWA tranche delivered separately.

## 1. Decision requested

> **P10-C4 implements construction commercial structure: BOQ lines, unit-rate build-ups, project estimates, and controlled project budget revisions — linked to `construction_projects` and optionally citing `finance_budgets` rows — without a second ledger, without posting journals from BOQ rows, and without implementing C5–C12.**

Confirm or amend before migration `0020+` is authored.

## 2. In scope (proposed Release 1 of C4)

| Area | Records (proposed) | Rules |
| ---- | ------------------ | ----- |
| BOQ structure | `construction_boq_versions`, `construction_boq_lines` | Versioned per project; lines reference WBS/activity optional; quantities + units; no auto journal |
| Rate analysis | `construction_rate_buildups`, `construction_rate_line_items` | Build-up to unit rate; revisions are new rows |
| Estimates | `construction_estimates`, `construction_estimate_lines` | Tied to BOQ version or ad-hoc lines; total is informative |
| Project budget | `construction_project_budgets`, `construction_project_budget_lines` | **Distinct** from `finance_budgets`; may store optional `finance_budget_id` citation when owner links to ledger account budget |
| Permissions | extend `construction.*` catalogue | e.g. `construction.manage_boq`, `construction.manage_budget` (exact codes in migration draft) |
| HTTP + PWA tranche | after migration | `/construction/commercial` reads + forms mirroring C1–C3 pattern |

## 3. Out of scope (unchanged deferred)

- C5 procurement/site stock, C6–C12, schedule baseline UI (separate from C4)
- Automatic commitment/actual posting, payment certificates, variations (C8–C9)
- `authority_limits` activation
- D Sams or any client-specific BOQ templates hardcoded in app

## 4. Finance boundary (mandatory)

Per `BOMI-IMPL-013-SCOPE.md` §2.2 and `BOMI-P10-DEC-009/010/011`:

- `finance_budgets` remain **organisational account budgets** (`finance.record_budget`).
- Construction project budgets are **project commercial envelopes**; linking to finance is an optional reference, not a merge of tables.
- No BOQ line posts `finance.post`.

## 5. Dependencies

- Accepted IMPL-013 C1–C3 + construction ops tranche 1
- IMPL-007 finance read/post patterns for optional citation tests
- G-INDUSTRY / construction grants for pilot scopes

## 6. Verification (when implemented)

- Disposable PG 16.16 isolation: tenant/node, revision chains, no journal side-effects
- API matrix 401/403/201
- PWA mock E2E + production journey row (after deploy)

## 7. Next step after confirmation

1. Author `database/migrations/0020_construction_c4.sql` + RLS + Prisma mirror  
2. Register provisional implementation package in `implementation-register.md`  
3. HTTP/PWA tranche 2 for construction commercial