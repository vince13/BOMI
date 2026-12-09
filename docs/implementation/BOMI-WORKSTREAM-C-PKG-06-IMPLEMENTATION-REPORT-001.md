# BOMI — C-PKG-06 Reporting and Finance Reconciliation (implementation report)

**Prepared:** 9 December 2026. **Status:** Implemented and **locally verified** (disposable PostgreSQL + mock Playwright). **Production verification pending** G-C4/G-C5 owner gates.

## Scope delivered

| Area | Delivery |
| ---- | -------- |
| **A. Reporting workspace** | `/reporting` — period + scope panel, KPI cards, explicit unavailable metrics |
| **B. Finance reconciliation** | `/finance/reconciliation` — invoice settlement classification, ledger totals, journal activity |
| **C. Read-only boundary** | GET-only controller; no write routes under `/operational/reporting` |
| **D. APIs** | `GET /api/v1/operational/reporting/operational-summary`, `GET .../finance-reconciliation` |
| **E. BL-05 integration** | `?q=` on operational list reads; `RemoteEntityPicker` + proxy query forwarding |

## Architecture

- **Server:** `ReportingOperationalController` (Nest) uses `AuthorisedRequestRunner` + `requirePermission` with `reporting.read` at the requested scope. Per-metric counts/sums check domain permissions (`finance.read`, `workflow.read`, etc.); denied permissions return `{ status: "unavailable", reason: "permission_denied" }` — **not** zero.
- **PWA:** Server-rendered pages call the same APIs via `apiGet`. Navigation: `nav-config.ts` (Reporting), finance hub link to reconciliation.
- **Foundation:** IMPL-010 reporting permissions and operational/finance tables; no new migrations.

## Metric sources (operational summary)

| Metric key | Permission | Source table | Notes |
| ---------- | ---------- | ------------ | ----- |
| `workflowSubmittedTasks` | `workflow.read` | `workflow_tasks` | Filter `status = 'submitted'`, period on `created_at` |
| `workflowTotalTasks` | `workflow.read` | `workflow_tasks` | Period on `created_at` |
| `openExceptions` | `reporting.read` | `operational_exceptions` | Period on `created_at` |
| `invoiceCount` | `finance.read` | `finance_invoices` | |
| `invoiceAmountTotal` | `finance.read` | `finance_invoices.amount` | Sum |
| `paymentAmountTotal` | `finance.read` | `finance_payments.amount` | Sum |
| `postedJournalCount` | `finance.read` | `finance_journals` | |
| `procurementOrderCount` | `procurement.read` | `procurement_orders` | |
| `procurementRequisitionCount` | `procurement.read` | `procurement_requisitions` | |
| `inventoryMovementCount` | `inventory.read` | `inventory_movements` | |
| `fbSettlementCount` | `food_and_beverage.read` | `food_and_beverage_settlements` | Unavailable if F&B grant missing |

## Finance reconciliation matching criteria

- **Invoices:** `matched` when sum of `finance_payments.amount` ≥ invoice amount; `partial` when 0 < paid < invoice; `unmatched` when no payments.
- **Ledger accounts:** debit/credit totals from `finance_journal_lines` for journals with `created_at` in period at scope.
- **Journal activity:** distinct posted journals and line counts in period.

Reconciliation is **read-only**; it does not post adjustments or imply audit sign-off.

## API contracts

- Query: `scopeType`, `scopeId` (uuid), `periodStart`, `periodEnd` (`YYYY-MM-DD`), Zod-validated.
- Auth: Supabase JWT + `x-tenant-id`; `reporting.read` required for both endpoints.
- Responses: JSON objects documented in controller; OpenAPI tags `operational-reads`.

## Tests executed (actual)

| Suite | Command | Result |
| ----- | ------- | ------ |
| Disposable integration (C-UX-04 + C-PKG-06 + BL-05) | `pnpm test:c-pkg-06-disposable` | **9/9 PASS** |
| G-C4 postflight helpers | `pnpm test:g-c4-postflight` | **4/4 PASS** |
| Playwright reporting (mock API) | `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:reporting` | **2/2 PASS** |
| Playwright domain-write (mock API) | `PLAYWRIGHT_CHROME=chrome pnpm --filter @bomi/web test:e2e:domain-write` | **2/2 PASS** |
| Typecheck | `pnpm typecheck` | **PASS** |
| Web build | `pnpm --filter @bomi/web build` | **PASS** |

## Limitations

- No trend/comparison charts beyond period-scoped counts (source data is period-aggregated only).
- F&B and hospitality/construction-specific KPIs only appear when respective grants exist.
- Production `reporting.read` grant for customer actors is **not** applied until owner runs hosted grant SQL (G-C4 extension or separate reporting grant request).

## Baseline preservation

- No P22; DEC-024 unchanged; commits `442d8d1`, `94ea554`, `9a2c0f4` preserved on `origin/main` until this work is committed separately.