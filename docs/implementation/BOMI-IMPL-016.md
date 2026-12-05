# BOMI-IMPL-016 — Operational PWA

Status: **IMPLEMENTED. NOT ACCEPTED.**

Scope: `docs/implementation/BOMI-IMPL-016-SCOPE.md`. Actual verification: `docs/implementation/BOMI-IMPL-016-TEST-RESULTS.md`.

## Registered package and delivered scope

Sequential **BOMI-IMPL-016** after accepted **BOMI-IMPL-015**. Existing Next.js app shell retained; existing BOMI tokens/design language retained; accepted APIs/domain model retained; no visual-only prototype, mock data, second source of truth, D Sams rollout, or accepted IMPL-001–015 rewrite.

Operational **PWA** remains standalone-capable through existing manifest; **no offline sync/service-worker offline mutation**, no sensitive cache, no claim of complete offline capability. No new deployment/hosted auth provider.

## Routes / workspaces delivered

- `/login`, `/` **Owner**, `/management` **Management**, `/finance` **Finance**, `/procurement` **Procurement**, `/inventory` **Inventory**, `/assets` **Assets**, `/food-and-beverage` **Food & Beverage**, `/workflow` **Workforce + Workflow**, `/evidence` **Evidence + audit**.
- `/api/session` POST/GET/DELETE; `/api/session/sign-out` POST; `/api/bomi/[...path]` GET/POST/PATCH proxy; existing `/api/health`, `/manifest.webmanifest`, `/docs`, `/docs-json`.
- Owner: authorised session, business/node/active-module totals, pending submitted tasks, operational exceptions (if `reporting.read`), audit, evidence references, effective permissions; no invented revenue/performance.
- Management: departments/teams/positions/staff/employments/assignments/outstanding; create department/staff/employment/assignment; responsible users/nodes; no inferred authority.
- Finance: ledger accounts, posted journals/lines, invoices, available payment/budget/commitment reads, transaction history; create account, balanced journal, invoice. No payment/posting implication from invoice; no fabricated payment.
- Procurement: suppliers/requisitions/orders/receipts/invoice matches; supplier/requisition/order/goods-receipt forms; no invoice match invented.
- Inventory: items/locations/calculated stock-levels/immutable movements/counts; item/location/move/adjust forms; no direct stock editing.
- Assets: shared asset read + registration; no separate asset source or journal inference.
- F&B: products/recipes/menus/menu products/service orders+lines/production+consumptions/waste/shared-ledger settlements; catalogue/order/production/waste/settlement forms; no pricing/POS/dispatch/return/offline extension; no second ledger/stock book.
- Workflow: tasks/submitted/outstanding/explicit decisions/escalations/delegations; submit/decision/escalation forms; `@Param` task ID handled safely; self-decision rechecked; no authority limits.
- Evidence: existing metadata/annotation reads + annotation viewer; audit; explicit no live R2/no full evidence-assurance claim. Unavailable ≠ empty.

Loading (`loading.tsx`), empty, permission `unavailable`, validation, conflict, server/service error, success + refresh states; responsive `overflow-x`, mobile grids, semantic labels/navigation. No `@mock`, sample, fake operating figures, or hidden failure.

## APIs reused / new bounded reads

**Reused:** `GET /api/v1/auth/session`, `/api/v1/tenants`, Organisation lists/grants/module activations, Workforce lists + existing POST/PATCH, Workflow lists/decisions/escalation reads + POSTs, Evidence lists/annotations + POST, Audit list, IMPL-015 Business-Control/F&B POSTs, existing shared application functions. Existing backend `@Post`, `@HttpCode(201)`, `@UseGuards(AuthGuard)`, strict Zod, `ApiExceptionFilter`, `AuthorisedRequestRunner`, `openAuthorisedSession`, `bomi_app`, `requirePermission`, RLS, `@nestjs/swagger`. No new accepted-record change.

**New read-only `apps/server/src/api/operational-read.controller.ts`** `GET /api/v1/operational`:

- `effective-permissions`: current actor only; active exact-node grant `code`, `scope_type`, `scope_id`, `source`.
- `inventory/stock-levels`: accepted inventory item/location/movement source; read-only calculated `on_hand_quantity`; `inventory.read`.
- Finance `finance/ledger-accounts`, `finance/journals`, `finance/journal-lines`, `finance/invoices`, `finance/payments`, `finance/budgets`, `finance/commitments`; `finance.read`.
- Procurement `procurement/suppliers`, `requisitions`, `orders`, `receipts`, `invoice-matches`; `procurement.read`.
- Inventory `inventory/items`, `locations`, `movements`, `counts`; `inventory.read`.
- `assets`; `asset.read`.
- F&B `fb/products`, `recipe-lines`, `menus`, `menu-products`, `service-orders`, `service-lines`, `production`, `production-consumptions`, `waste`, `settlements`; `food_and_beverage.read`.
- `workflow/decisions`; `workflow.read`.
- `exceptions` existing `operational_exceptions`; `reporting.read`.
- Strict `scopeType`+`scopeId` pair, `limit` 1–100, `offset`; no client tenant/actor/permission/table/order; no mutation. No read implied by write. RLS + tenant + permission + no raw error.
- `reporting_permission_grants` added to `requirePermission` allowlist; no grant-writing route and no permission model change.

No unsupported capability filled with fabricated data. Disabled/unavailable distinguished. Existing `PATCH workforce/departments` allowed only through proxy, not newly added. No new Hospitality/Construction/Reporting/AI/R2/PWA write.

## Files changed

Backend: `apps/server/src/api/operational-read.controller.ts`; `apps/server/src/bootstrap/app.module.ts`; `apps/server/src/modules/organisation/application/require-permission.ts`. No migration/Prisma/accepted DB change. Added IMPL-016 read tests in existing real-PG test runner; no accepted IMPL-015 record rewritten.

PWA `apps/web`: `src/app/page.tsx`, `layout.tsx`, `loading`, error, manifest retained; `(app)` layout + 8 workspaces + `/login`; `AppShell`, `PageHeader`, `DataPanel`, `ApiForm`, `JournalForm`, `AnnotationViewer`, `LoginForm`; `lib/api.server.ts`, `session.server.ts`, `organisation.server.ts`, `records.ts`; API session/signout/proxy; `globals` retained. `playwright.config.ts`, `playwright.operational.config.ts`, tests. No package dependency/cloud change. **No `apps/web` secret client env**; `.server`, no token storage/render, no raw backend detail. `NEXT_PUBLIC` none. No `localStorage`.

Docs: `docs/implementation/BOMI-IMPL-016-SCOPE.md`, `BOMI-IMPL-016.md`, `BOMI-IMPL-016-TEST-RESULTS.md`, `implementation-register.md`, `approval-register.md`, `deferred-scope-register.md`; `BOMI-IMPL-015.md` untouched; `BOMI-IMPL-015-SCOPE`/test results untouched.

## Security and permission verification

Existing **HS256** `@AuthGuard` + `verifySupabaseAccessToken`, no JWKS/provider change. `openAuthorisedSession` active membership/tenant selection + `SET LOCAL ROLE bomi_app` + transaction-local `set_config(...,true)`, rollback/cleanup. Web session token httpOnly/SameSite/secure-prod, no token in client/browser render/proxy body; tenant not accepted inside domain body; `x-tenant-id` controlled server-side. Login verifies tenant list + session, no client actor. Proxy allowlist no auth/admin path, no `authorization`/`x-tenant-id` forwarding, JSON only, 1MB, CSRF `x-bomi-request`, origin host/forwarded host, no raw DB. `@ApiForm` no actor/tenant/owner/role/submitted/permission/provisioned fields. `canAny` only hides controls; backend `requirePermission`, accepted triggers, RLS recheck. `workflow` self-decision rules retained. No `authority_limits` activation. **R9 unchanged**. PostgreSQL tests prove read permission not inferred from write + tenant/session regression, not hosted proof.

## Incomplete / deferred

Operational API/pWA foundation only. **No hosted staging/production, live D Sams, real business onboarding, hosted auth origin, live R2, full offline sync, complete evidence assurance, PWA performance/WCAG audit claim.** No payments/POS/pricing/extra F&B/dispatch/return, procurement invoice-match form, Hospitality/Construction expansion, deferred AI, `pgmq`, live `pgmq`, reporting redesign, new evidence source, permission redesign. No owner decision needed for local handback. Owner acceptance pending.

## Security records retained

**R9 remains OPEN.** Accepted IMPL-014 WP01 exception `docs/implementation/BOMI-IMPL-014.md` `Owner acceptance` → `Remaining hospitality_reference(text,uuid) security exception (R9)`: `bomi.hospitality_reference(text,uuid)`, `pg_trigger_depth`, TEMP, `bomi.enforce_hospitality_write`, `CURRENT_USER`, `bomi.hospitality_record`, **RES-8**, `0012`, `0014`, `014`, separate hospitality trusted-owner design, local != hosted. Supabase/Supavisor/PgBouncer `TEMP`,`EXECUTE`,managed roles,`SET LOCAL ROLE`,`set_config(...,true)`,cleanup,pooler reuse,adversarial verification outstanding. **RES-1–RES-8 open.** `authority_limits.enforcement=not_enforced`. No inherited residual closed/waived/reclassified. No unrelated deferred feature reopened. `docs/implementation/deferred-scope-register.md`.
