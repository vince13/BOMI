# BOMI-IMPL-016 — Operational PWA

Status: **IMPLEMENTATION AUTHORISED; IMPLEMENTED. NOT ACCEPTED.**

## Objective

Extend the existing Next.js/PWA application with connected, permission-aware operational workspaces over accepted BOMI APIs and domain records. No mock data, second source of truth, visual-only prototype, D Sams rollout, or accepted-package redesign.

## Workspaces

1. Owner: organisation status, operational totals, pending work, exceptions, audit.
2. Management: departments, teams, positions, staff/employments, assignments, tasks, outstanding actions.
3. Finance: ledger accounts, posted journals/lines, invoices, available payment/budget/commitment reads, history; existing create-account/journal/invoice forms.
4. Procurement: suppliers, requisitions, orders, receipts, invoice matches; existing supplier/requisition/order/receipt forms.
5. Inventory: items, locations, stock levels, movements, counts; existing item/location/movement forms.
6. Assets: shared asset register; existing registration form.
7. Food & Beverage: products, recipes, menus/menu products, service orders/lines, production/consumptions, waste, settlements; existing validated write forms.
8. Workforce + Workflow: staff, assignments, tasks, explicit decisions, escalation; existing create/decision forms.
9. Evidence + Audit: metadata, annotations where existing API permits, audit, optional reporting exceptions; no evidence assurance reopening or live R2 claim.

## Security/API boundary

Existing `AuthGuard`, `openAuthorisedSession`, HS256, tenant membership, exact-node permissions, RLS, `requirePermission`, strict validated APIs, `ApiExceptionFilter`, `@nestjs/swagger`; no permission/tenant redesign; no authority-limit activation. Server-side web session proxy keeps bearer token/tenant out of client-supplied authorization headers and request bodies. No client actor/tenant/owner injection. Permission hiding is usability only; backend rechecks.

### New bounded read APIs (no new source of truth)

`GET /api/v1/operational/effective-permissions`, `GET /api/v1/operational/inventory/stock-levels`, and read-only `GET /api/v1/operational/...` lists over accepted finance/procurement/inventory/asset/F&B tables; `operational_exceptions` with existing `reporting.read`. Safe scope/limit/offset; no mutation. Existing evidence/audit/workforce/workflow/organisation reads are reused. Any precise unsupported capability is explicitly shown unavailable; no data is fabricated.

## States, responsiveness, PWA

Real connected server rendering + bounded client forms; loading, empty, unavailable, validation, permission, conflict, error, success; responsive accessible markup; established BOMI tokens; standalone PWA manifest retained. No offline-sync, service-worker offline mutation, cache of sensitive data, or unverified offline claim.

## Exclusions

No accepted IMPL-001–015 rewrite; no R9 remediation; no residual closure; no authority-limit activation; no hosted auth provider redesign; no live R2/`pgmq`; no Hospitality/Construction/AI expansion; no complete evidence-assurance reopening; no D Sams/onboarding/deployment; no live/shared DB; no cloud/credentials/staging/production; no Git operation; no offline sync; no unrelated deferred feature.
