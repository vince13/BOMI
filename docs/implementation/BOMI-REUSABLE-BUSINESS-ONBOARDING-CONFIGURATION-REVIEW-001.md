# BOMI Reusable Business Onboarding and Configuration Workspace — Review 001

**Date:** 6 December 2026. **Review and scope only; no implementation, package reservation, code, schema, API, permission, accepted-record, live-DB, infrastructure, deployment, Git, or D Sams change.** No `BOMI-IMPL-017`. Accepted **IMPL-001–016** baseline; **DEC-024** concurrent design / sequential implementation; no P22.

**D Sams Gate B is paused.** Gate A passed; Gate B not started. Existing Gate B documents, **13 approved policies**, **74 outstanding references**, and decision-register statuses are unchanged. No D Sams configuration, actual data, or workbook requirement. This proposal is not operational readiness.

**R9 OPEN; RES-1–RES-8 OPEN; `authority_limits.enforcement=not_enforced`.** Hosted security/evidence/infrastructure remains separate.

## 1. Current baseline: IMPL-001–016

No accepted package reopened. No duplicate source of truth.

- **001 Foundation / 002 Identity:** tenants, user accounts, active memberships, subject→account mapping, `openAuthorisedSession`, `AuthorisedSessionError`, `DatabasePool`, `AuthGuard`, `bomi_app`, `bomi_login`, `SET LOCAL ROLE`, transaction-local `set_config`, tenant selection, `resolveAuthorisedTenant`, HS256, `ApiExceptionFilter`. Current hosted verification and inherited `IMPL-002` exceptions remain.
- **003 Organisation:** `legal_entities`, `businesses`, `brands`, `branches`, `locations`, exact-node `scope_type/scope_id`, `organisational_memberships`, `industry_module_activations`, `module_access_grants`, permission catalogue/conflicts, `access.manage_grants`, `requirePermission`, `requireAccessManageGrants`, RLS, audit. No industry on a business.
- **004 Workforce:** `workforce_members`, `employments`, `assignments`, `departments`, `teams`, `positions`, `recordEmployment`, `workforce.read`, `workforce.manage_structure`, `workforce.manage_employment`. Employment ≠ membership ≠ grant. No attendance/shift.
- **005 Workflow:** `workflow_tasks`, `workflow_decisions`, `workflow_escalations`, `workflow_delegations`, `submitWorkflowTask`, `recordWorkflowDecision`, `workflow.submit`, `workflow.approve`, `workflow.escalate`, `workflow.delegate`, `workflow.read`, no-self-decision, append-only, no automatic transaction effects or notifications; `authority_limits` off.
- **006 Evidence/audit:** immutable `evidence_objects`, separate `evidence_annotations`, `evidence.capture/read/annotate`, `audit.read`, append-only `audit_events`, `registerEvidenceOriginal`, provenance references, RLS. R2 object-storage port exists; **no live R2 byte/checksum/retention/recovery assurance**.
- **007 Finance:** shared double-entry `finance_journals`, `finance_journal_lines`, `record_posted_journal`, `postFinanceJournal`, `recordFinanceInvoice`, separate invoice/payment/budget/commitment, `finance.*`, `finance.record_payment`, `procurement.match_invoice`, no invoice→payment implication, no second ledger, no automatic reconciliation/close, no `authority_limits`.
- **008 Procurement/inventory/assets:** suppliers, requisitions, orders, full-order receipts, `recordGoodsReceipt`, invoice-match table, `recordStockMovement`, stock items/locations, immutable movements, `inventory.*`, no partial automation, shared assets, `asset.register`, `asset.read`, `asset_owner`, `cost_journal_id`, evidence reference. Invoice matching is not payment.
- **009 F&B:** shared inventory + shared ledger; `fb_products`, `fb_recipe_lines`, `fb_menus`, `fb_menu_products`, `recordFoodProduction`, `record_fb_production`, `record_fb_waste`, `fb_service_orders`, `fb_service_lines`, `settleFoodService`, `settle_fb_service`, `food_and_beverage.*`, `food_and_beverage.manage_production`, `record_service`, `record_waste`, plus separate inventory/finance permissions. No pricing/POS, auto recipe scaling, production variance, cancellation/return/reversal, dispatch, payment, or `authority_limits`. Accepted `fb_dispatches`/`fb_returns` DB is not exposed.
- **010 Reporting:** `prepareManagementReport`, `reporting.prepare`, management reports, operational exceptions, exception/evidence reviews, investigations/findings, `reporting.*`; no second truth, no automatic posting/stock, no full PWA.
- **011 AI:** static evidence-linked analyses/reviews/configuration proposals/activations; no AI runtime/provider/consequential automatic action; deferred unrelated.
- **012 Hospitality:** accepted reusable hospitality core, permissions, shared inventory/finance/evidence/workflow, `bomi.hospitality_record`, R9/RES-8 interaction; H2–H10 deferred, no PWA/onboarding.
- **013 Construction:** accepted **C1–C3** project/site/WBS/schedule/progress/verification/delay core; `construction.*`, shared core; **C4–C12 deferred**; no PWA/onboarding.
- **014 Platform:** `@nestjs/swagger`, `@ApiBearerAuth`, `@UseGuards`, strict `@bomi/validation`, `@Post`, `@Get`, `@Patch`, `@HttpCode(201)`, safe error mapping, Core APIs, no raw DB detail. R9 hardening **accepted with exception**, not hosted closure.
- **015 Business-Control/F&B APIs:** reuse existing services; no accepted-record change or additional payment/count/cancellation/matching/partial receipt.
- **016 Operational PWA:** existing Next.js 15/React 19/Tailwind `@bomi/design-system`, `AppShell`, `/login`, Owner, Management, Finance, Procurement, Inventory, Assets, F&B, Workflow, Evidence, `/api/session`, safe server proxy, httpOnly/SameSite, `@ApiForm`, `@JournalForm`, `@AnnotationViewer`, `@DataPanel`, `@effective-permissions`, bounded reads, `@stock-levels`, loading/empty/unavailable/error/success, responsive, **no offline**, no `apps/web` hardcode.

### Reviewed sources

Inspected repository apps/server, apps/web, packages/validation, packages/permissions, database migrations `0001`–`0014`, RLS, accepted IMPL scope/implementation/test records **001–016**, accepted reviews, implementation/approval/deferred registers, `BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE`, `BOMI-IMPL-STRUCTURE-ARRANGEMENT-001`, relevant ADR/P10/P11/P16/P18/P20/P21 sources, D Sams readiness + Gate A/B records. No live/shared DB or hosted verification. No claim every line was read; listed sources and relevant code inspected.

## 2. Existing capability inventory

| Area                       | Already exists; reusable                                                                                                                                                                                                                                                     | Not currently provided                                                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity/access            | `tenant_membership`, existing user accounts, `@bomi.user_account_for_subject`, active membership, `access_permission_grants`, `module_access_grants`, `permission`, `permission_conflicts`, `requirePermission`, no self-grant, exact node, `bomi_app`, no `@role` injection | Hosted provisioning, actual account setup, reusable onboarding contributor assignment, section-level access, no-self review workflow, activation approval; no account-isolation weakening                        |
| Organisation               | create legal entity/business/brand/branch/location; organisational membership; `@POST module-activations`; `@PATCH` department; audit; scope                                                                                                                                 | tenant creation, membership provisioning, organisation update, module withdrawal/update, location operational settings, `@approved` activation, onboarding resume; append-only/manual accepted records preserved |
| Workforce                  | member/employment/assignment/department/team/position create + reads; `recordEmployment`; `@PATCH` department; `workforce.*`                                                                                                                                                 | user provisioning, actual role template, role/business approval policy, attendance/shift, staff onboarding review, self-approval orchestration                                                                   |
| Procurement                | supplier; requisition; order; `recordGoodsReceipt`; `procurement.*`; separate `@POST finance/invoices`; read-only match                                                                                                                                                      | supplier contact/payment terms, purchasing policy, auto approval, partial receipt, discrepancy object, cancellation, invoice-match write, opening-source onboarding                                              |
| Inventory/assets           | item/location create; transfer/issue/adjustment; `recordStockMovement`; immutable history; `@stock-levels`; no negative; `inventory.*`; `inventory.count` accepted DB; asset register                                                                                        | units/category config, custody owner, stock-count POST/PWA, auto adjustment, reservations, opening-stock guided workflow, asset maintenance/depreciation                                                         |
| F&B                        | module activation; products/recipes/menus; production; `recordFoodProduction`; `record_fb_waste`; service order/lines; `settleFoodService`; shared inventory/finance                                                                                                         | pricing/POS, auto scaling/variance, recipe version/approval, unit conversion, industry onboarding, opening production data, PWA dispatch/return/cancellation/payment, unsupported workflows                      |
| Hospitality / Construction | accepted core + permissions + shared services + module activation                                                                                                                                                                                                            | no reusable onboarding profile, no broader PWA, no reopening H2–H10 or C4–C12                                                                                                                                    |
| Finance                    | accounts/journals; `recordFinanceInvoice`; `postFinanceJournal`; `record_posted_journal`; payment/budget/commitment DB; `record_payment`; invoice match DB; F&B settlement                                                                                                   | business currency setup, accounting/opening-balance guided configuration, no-opening import, external reconciliation, payment HTTP/PWA, auto matching, daily close, `authority_limits`, no-auto thresholds       |
| Evidence                   | metadata create/read; annotation DB + read; `registerEvidenceOriginal`; `@append-only`; safe access; R2 adapter; `@audit`                                                                                                                                                    | live R2 bytes; checksum roundtrip; retention/access/recovery configuration; verified-byte review; source→onboarding field linkage; PWA annotation creation assumed; no evidence proof                            |
| Workflow/reporting         | `submitWorkflowTask`; `recordWorkflowDecision`; `bomi.record_operational_exception` DB; `prepareManagementReport`; no self; append-only; `@reporting.*`                                                                                                                      | onboarding-specific approval linkage, section review, clarification, notifications, no-auto approval, full `@PWA` reporting                                                                                      |
| Validation/readiness       | `ZodValidationPipe`, `.strict`, DB constraints/triggers/RLS, `ApiExceptionFilter`, `@OpenAPI`, permission checks, no raw DB error, safe PWA states                                                                                                                           | generic cross-section validation, readiness dashboard, draft schema, missing/unknown handling, readiness gate, no `@unapproved` activation                                                                       |
| Manual Gate B              | workbook, guide, collection pack, handover, protocol, submission tracker, readiness sheet, 74 references                                                                                                                                                                     | digital replacement; manual pack currently not configuration proof                                                                                                                                               |

**Nothing above requires new duplicate organisation, user, inventory, finance, permission, or evidence tables.** The only genuinely new domain is onboarding orchestration referencing canonical records.

## 3. Gap analysis

1. **No reusable onboarding session/draft.** No tenant-scoped session, resumable section, status, contributor, source/evidence reference, revision, review history, or approval/activation linkage. Existing `@workflow` is a useful substrate, not an onboarding model.
2. **No `/onboarding` PWA.** Existing operational forms create individual canonical records; no shared multi-step shell, progress, missing-item review, clarification, multi-contributor assignment, owner review, or controlled activation.
3. **No atomic onboarding provisioning/configuration service.** Independent accepted POSTs are append-only; no transaction spanning optional records, rollback, no-partial setup, organisation update, membership provisioning, or activation approval. Existing services remain source of truth.
4. **No generic cross-section validation/readiness.** No cross-check for scope, units, currency, recipes, stock, opening balances, evidence, SoD, module readiness, unresolved blockers, or no-auto activation.
5. **No onboarding revision/source model.** No supersedes/correction linkage tied to canonical version; no silent update; preserve immutable canonical records. No invented source or `@unapproved` acceptance.
6. **No industry profile registry** specifically for onboarding. Module activation exists but no reusable F&B/Hospitality/Construction optional sections; no new industry or `@P21` phase.
7. **No reusable TechMaloo-on-behalf model.** Existing membership + exact-node `@access.manage_grants` can support it; no new role, hidden authority, credential provisioning, or bypass exists.

**Module-specific gaps** (not claims accepted packages are broken): no generic unit conversion/category; no supplier contact/payment-term field; no POS/pricing; no partial receipt/cancellation; no `@POST inventory.count`; no opening-balance importer; no payment/match PWA; no R2 verified bytes; no offline. Keep these separate; don't turn deferred modules into onboarding prerequisites.

## 4. Recommended product architecture

**Reusable Business Onboarding + Configuration Workspace** in existing `@AppShell`, not Excel clone. Shared `@PWA`, multi-tenant, multi-organisation, industry-neutral.

- New **onboarding orchestration only**: `onboarding_session`, `onboarding_section`, `onboarding_contributor`, `onboarding_source`, `onboarding_revision`, status, review/approval references. Store references, not copied canonical organisation/user/inventory/finance/evidence truth.
- Typed section schema registry with common base + optional industry profiles. Unknown, blank, not applicable, unavailable, missing, deferred, rejected, and unapproved are distinct. No invented defaults.
- **Stages are separate:** information collection → technical validation → owner approval → controlled activation. `@RECEIVED` isn't `@VALIDATED`; no `@unknown`→`@approved`; no automatic `@module_activation`; no `@unapproved`.
- **Save/resume incomplete drafts** transactionally; no partial canonical commits; no fake completion. Corrections append revisions; no silent rewrite; no accepted-record reopen.
- **Multiple authorised contributors** assigned per section; ownership/accountability preserved; `@submitted_by`, `@reviewed`, `@changed`, `@approved`, `@activated`, `@source`, `@evidence`, `@scope`, `@actor` from server/session; no client identity injection.
- **Separation of duties:** collector ≠ reviewer ≠ approver ≠ activator where practical; no self-approval/self-review/self-grant; `@workflow.approve` doesn't equal transaction or module activation; no `@authority_limits`.
- **TechMaloo on behalf of clients** uses existing active membership + exact-node `@access.manage_grants`, no hidden bypass/new role/credential action.
- **`@R9`, `@RES`, R2, `@infrastructure`, `@migration`, `@staging`, `@production` are independent readiness gates**, not onboarding policy fields or automatic consequences.
- **No `@authority_limits` activation.**

## 5. Frontend proposal

**Routes (not created):** `/onboarding`, `/onboarding/new`, `/onboarding/:sessionId`, `/onboarding/:sessionId/:section`, `/onboarding/:sessionId/review`, `/onboarding/:sessionId/activation`. Add PWA nav link. Reuse responsive `@AppShell`, `@PageHeader`, `@ApiForm`, `@DataPanel`, safe proxy/session/CSRF/origin, existing styling.

**Sections:** identity/organisation; locations/facilities; workforce/access; procurement; inventory/opening; industry/F&B/Hospitality/Construction; finance; evidence; review; activation. Optional/mandatory/not-applicable/deferred per profile.

**Journeys/screens:** create; choose tenant/organisation + industry; assign contributor; complete section; save/resume; supply source/evidence; mark unavailable not invent; auto/static missing checks; request clarification; submit; technical validation; owner review; approval; readiness; controlled activation; audit/history. Loading, empty, unavailable, validation, conflict, error, success. No offline/R2 promise, no mock data, no raw DB, no no-permission controls. `@unavailable` ≠ `@empty`, `@missing` ≠ `@not applicable`, `@unknown` ≠ `@approved`.

## 6. Backend proposal

**Reuse:** NestJS, `AuthGuard`, `openAuthorisedSession`, `AuthorisedRequestRunner`, `DatabasePool`, `ApiExceptionFilter`, `ZodValidationPipe`, strict Zod, `@nestjs/swagger`, `bomi.current_tenant_id`, `bomi.current_user_account_id`, `requirePermission`, exact-node permissions, RLS, triggers, `@workflow`, `@audit`, existing `postFinanceJournal`, `recordFinanceInvoice`, `recordGoodsReceipt`, `recordStockMovement`, `recordFoodProduction`, `settleFoodService`, `record_fb_waste`, `recordEmployment`, `submitWorkflowTask`, `recordWorkflowDecision`, `registerEvidenceOriginal`, existing organisation/module APIs and R2 adapter. **No new permission code in the recommendation.**

**Only extend onboarding:** GET session/section/readiness; POST/PATCH draft + source + contributor + `save`, `submit`, `request clarification`, `review`, `approve`, `activation`. Actual canonical writes call existing services. **No `@POST payment`, `@POST match`, `@POST inventory.count`, POS, auto opening/historical import, or bypass.**

**Transaction + `@append-only` + audit + idempotency + rollback + no partial onboarding commit.** Preserve existing insert-only canonical records; no migration proposed here. **No `@unapproved`, no hidden activation, no `@authority_limits`, no `@R9` workaround.**

## 7. Data + security considerations

- **Tenant/org:** `@RLS`, `bomi.current_tenant_id`, exact scope, no cross-tenant, no client `@tenantId`, no cross-module grant inference, no hardcoded D Sams.
- **Permissions vs business approval vs responsibility:** `@workflow.approve` + `@access.manage_grants` + actual operation permission all separate. Existing `@permission_conflicts`, no self-grant/self-approval/self-review, no `@role` inference, no `@authority_limits`.
- **Auditability:** source/provenance, `@append-only`, `@audit`, no hidden editing, no fake actor, no raw error; no accepted `@audit` rewrite.
- **Evidence:** actual source + access + retention + independent review; no proof, no byte, no checksum, no R2, no RES-2 closure, no CCTV.
- **No duplicate truth:** canonical records remain authoritative; onboarding draft references not activated shadow data.
- **Draft security:** least privilege, no secrets in draft/evidence, no sensitive cache, no offline sync, no raw credential, no `@PUBLIC`.
- **R9/RES and hosted checks** separate; no activation because local `@RLS`/unit/PWA tests passed.
- **No `@authority_limits`, no auto `@threshold`.**

## 8. Industry configuration

Common `@onboarding` + typed profiles; no `@D Sams`-only or F&B-only core.

- **F&B:** organisation, locations, `@inventory`, `@product`, `@menu`, approved recipe, quantity, yield source, production/waste, service/settlement, shared finance/evidence, `@food_and_beverage`; no pricing/POS/auto scaling/variance.
- **F&B bakery + restaurant:** same shared module, separate departments/locations; no hardcode.
- **Hospitality:** reuse `@hospitality`, `@room`, `@reservation`, `@stay`, permissions, shared finance/evidence/workflow; no new source; no H2–H10.
- **Construction:** reuse C1–C3 project/site/WBS/schedule/progress/permission + shared; no C4–C12.
- **Future industries:** no industry on business, no new phase; optional typed sections + `@module_activation`, no unrelated.

## 9. D Sams application (potential first adopter, not design source)

**Gate A passed; Gate B not started; no Gate C/D/E/F inference.** Preserve workbook, guide, pack, handover, protocol, 74 references, 13 policies, no `@production`. No `@D Sams` hardcode.

Future workspace can replace manual workbook collection with common identity/organisation/location, Bakery + Restaurant, workforce/access, procurement, inventory/opening, F&B recipes/production/waste/service, finance, evidence, review, activation. Actual D Sams facts later only. Existing Gate B evidence remains historical; no automatic import, no `@unapproved`, no Gate B completion.

## 10. Technical dependencies / separate workstreams

Local onboarding foundation doesn't require unrelated hosted production work, but **actual hosted activation, live migration, live evidence, production, and D Sams pilot are separate**.

- **R9 OPEN** `@hospitality_reference`, `@pg_trigger_depth`, `@TEMP`, `@EXECUTE`, `@PUBLIC`, `@RES8`; `@hospitality_reference` safe removal needs separate trusted-owner hospitality design; no remediation here.
- **RES-1 `@bomi_app` session-actor trust; RES-2 evidence/R2; RES-3 journal flag; RES-4 stock flag; RES-5 movement cause; RES-6 reporting flag; RES-7 AI flag; RES-8 hospitality trusted owner** all open.
- Hosted `@Supabase`, `@Supavisor`, `@PgBouncer`, managed roles, `@TEMP`, `@EXECUTE`, `@SET LOCAL ROLE bomi_app`, `@set_config(...,true)`, `@RLS`, cleanup/pooler reuse, no migration runtime.
- R2, `@checksum`, byte roundtrip, `@RES2`, retention/recovery, `@backup`, `@restore`, `@PITR`, `@RPO`, `@RTO`, `@monitoring`, `@incident`, `@data protection`, `@hosting`, `@staging`, `@credential`, `@migration`, `@rollback`, production.
- `@authority_limits.enforcement=not_enforced`.
  No `@R9`, `@RES`, R2, `@RES2`, `@migration`, `@infrastructure`, `@production`, `@authority` silently satisfied.

## 11. Recommended next implementation scope

**Next priority: Reusable Business Onboarding + Configuration Workspace.** **Multiple sequential independently verifiable packages; no `BOMI-IMPL-017`, no reservation, no registration, no implementation now. DEC-024.**

### Proposed sequential slices — names, not IDs

1. **Onboarding foundation + draft/source model:** session, sections, contributor, source/evidence, revision, audit, RLS, permission, rollback, no second source.
2. **Shared PWA + identity/organisation/location:** route, save/resume, progress, source, review, `@AppShell`, no offline/R2/hardcode.
3. **Workforce/access + multi-contributor:** membership/assignment, responsibility, no-self, exact-node, compensating, `@workflow`.
4. **Cross-section validation + readiness + controlled activation:** unknown/missing/conflict/unapproved/deferred, owner/independent review, no auto activation.
5. **Industry profiles:** shared F&B/Hospitality/Construction, no new industry/P21, no reopen deferred.
6. **Later D Sams adoption:** separate Gate B + Gate C–F, no live data in this review.

**Implement first:** persistent draft + shared PWA shell + identity/organisation/location + source + owner review + audit + RLS; reuse canonical records; no auto activation, no migration beyond separately reviewed first slice, no offline, no R2 assumption.

### Future registration + measurable acceptance (not accepted now)

Multi-tenant/org; no hardcode; reusable typed industry profile; save/resume; transactional no-partial; strict validation; no invented; source/evidence; `@append-only` audit; `@RLS`; exact permission; no-self; no hidden; no raw; safe API; existing source reuse; no second truth; no `@unapproved`; no auto; test local + component + API + realistic + permission + rollback + responsive + states; no skipped required tests; no hosted inference.

**Work packages aren't packages/IDs; nothing registered.** Nothing registered.

## 12. Explicit exclusions / deferred

**Outside immediate scope:** POS; pricing; payment entry; bank/cash auto; matching/reconciliation/close auto; `@POST payment`, `@POST match`, `@POST budget`, `@POST commitment`; inventory-count PWA; `@unapproved` opening/historical import; no `@authority_limits`; no production.

No new POS/pricing; partial receipt; cancellation/return/reversal; dispatch; invoice match write; unit conversion; stock reservation; opening import; asset maintenance/depreciation; offline/offline sync; R2/live R2/RES2; CCTV; AI; H2–H10; C4–C12; unrelated reporting/assurance; pgmq; no POS inference.

**No accepted feature reopened; no `@Hospitality`, `@Construction`, AI, R2, CCTV, offline, `@production`, `@migration`, `@staging`, `@hosted`, `@infrastructure`, `@credential`, `@Git`, `@R9`, `@RES`, `@authority` change.** `@D Sams` actual data not invented.

## 13. Owner decisions required

Only genuine future input; no automatic resolution.

- Confirm **next scope + sequential package registration**, which proposed slice(s), work packages, no unrelated combination.
- Confirm **activation policy**: mandatory/optional/unknown/deferred, evidence, independent review, owner approval, `@module_activation`, no `@unapproved`, no auto.
- Confirm **role/separation policy**: contributors, owner, manager, reviewer, approver, activator, TechMaloo, no-self, no-self-grant, compensating; no `@authority_limits`.
- Confirm **evidence policy**: source, retention, access, R2, `@RES2`, no proof, no `@unapproved`.
- **Separately authorise** hosted infrastructure, staging, credentials, `@migration`, `@R9`, `@RES`, R2, backup/restore/PITR/RPO/RTO/monitoring/incident, production.
- Supply **actual D Sams data** only later in `@Gate B`; no invented values.
  No `@authority_limits` activation; no `@R9`/`@RES` changes; no `@GateB` inference.

## Final recommendation

**Yes: make Reusable Business Onboarding + Configuration Workspace the next development priority. Multiple sequential packages, not one large package.** No `@IMPL017`, no package created. First implement smallest useful foundation in slice 1, then sequential slices. `@D Sams` is potential adopter, not hardcoded. No immediate POS, `@payment`, offline, R2, `@unapproved`, `@production`, `@migration`, `@authority_limits`.

**Repository inspection completed. No code, database/schema, API behaviour, permission, infrastructure, deployment, accepted-record, live-data, or Git state changed.** R9 OPEN; RES-1–RES-8 OPEN; `@authority_limits.enforcement=not_enforced`. **Stop; await owner direction before creating or implementing next numbered package.**
