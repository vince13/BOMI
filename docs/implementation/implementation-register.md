# Implementation register

Updated 10 December 2026, after **Milestones 2 & 3 owner acceptance** (D Sams production tenant). Prior: Milestone 1 owner acceptance. Prior snapshot: 8 December 2026 (IMPL-017 C-18). The execution order follows the arrangement in `BOMI-IMPL-STRUCTURE-ARRANGEMENT-001.md`, adopted on 30 November 2026. This register traces P20 and P21. It does not replace those documents. It does not create P22.

**Current execution pointer (MVP launch):** **BOMI-IMPL-001 through BOMI-IMPL-017 are accepted.** Programme **C→D→B→A** deploy evidence is locked in `docs/implementation/BOMI-MVP-LAUNCH-TRACKER-001.md` §B (baseline COMPLETE). **Active programme:** **Milestone 6 — MVP user-ready release** (`BOMI-MVP-LAUNCH-TRACKER-001.md` §M6); gap mirror `BOMI-MVP-USER-READY-GAP-REGISTER-001.md`; **Milestone 5** deferred until M6. Milestone 4 register hygiene ✅. **Milestones 1–3** owner-accepted on MVP launch track (`BOMI-MVP-MILESTONE-{1,2,3}-OWNER-ACCEPTANCE-001.md`). D Sams tenant `b98b020f-3696-4309-bf8d-30870d0890fa`. **Single progress file:** `docs/implementation/BOMI-MVP-LAUNCH-TRACKER-001.md`. R9 / RES / `authority_limits` remain open unless blueprint notes owner acceptance. D Sams = dedicated tenant in existing Supabase project, not a new infra project, per owner 9 December 2026.

P10’s approval on 29 November 2026 closes the Construction blueprint gate. It does not move Hospitality or Construction ahead of Food & Beverage, reporting, or AI.

Package numbers are identifiers. Execution follows the order below, not the numeric order.

## Execution order

| Step | Package             | Responsibility                                                                                                                                               |
| ---- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Done | BOMI-IMPL-001       | Engineering foundation                                                                                                                                       |
| Done | BOMI-IMPL-002       | Identity, authentication, and database session                                                                                                               |
| Done | BOMI-IMPL-003       | Organisation, activation, permissions, and cross-module grants. Accepted 30 November 2026                                                                    |
| Done | BOMI-IMPL-006       | Evidence and audit foundation. Accepted 30 November 2026                                                                                                     |
| Done | BOMI-IMPL-004       | Workforce, departments, and teams. Accepted 30 November 2026                                                                                                 |
| Done | BOMI-IMPL-005       | Workflow, tasks, approvals, and separation of duties. Accepted 30 November 2026                                                                              |
| Done | BOMI-IMPL-007       | Financial integrity. Accepted 30 November 2026                                                                                                               |
| Done | BOMI-IMPL-008       | Procurement, inventory, and the shared asset register. Accepted 30 November 2026                                                                             |
| Done | BOMI-IMPL-009       | Food & Beverage module. Accepted 30 November 2026                                                                                                            |
| Gate | D Sams Oven & Table | First deployment of that module. Not a package                                                                                                               |
| Done | BOMI-IMPL-010       | Reporting and operational assurance. Accepted 1 December 2026. Six residuals remain open                                                                     |
| Done | BOMI-IMPL-011       | AI management intelligence and AI-assisted configuration. Accepted 1 December 2026. Seven residuals remain open                                              |
| Done | BOMI-IMPL-012       | Hospitality module. Accepted 2 December 2026. Eight residuals remain open                                                                                    |
| Done | BOMI-IMPL-013       | Construction module, Release 1 (P10 C1–C3 only). Accepted 4 December 2026. P10 C4–C12 remain deferred; eight inherited residuals plus bounded R9 remain open |
| Done | BOMI-IMPL-014       | Platform Runtime Authentication, Core HTTP API and R9 Security Closure. Accepted with recorded WP01 security exception. WP02/WP03 accepted; R9 open.         |
| Done | BOMI-IMPL-015       | Business-Control and F&B Operational APIs. **ACCEPTED.**                                                                                                                                   |

IMPL-006 keeps its number and runs before IMPL-004. IMPL-013 is released after IMPL-012. Its technical dependency is the shared core and the Stage 7 entry gate, not Hospitality’s screens.

## DEC-024

Approved by the project owner on 30 November 2026. Design is concurrent. Implementation is sequential. This register’s execution order is how that decision is carried out. It does not amend the P20 or P21 texts.

| Stage | Work                                                                      | Packages                                                                       |
| ----- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| A     | Universal platform, reusable by all three industries                      | IMPL-001, IMPL-002, IMPL-003, IMPL-006, IMPL-004, IMPL-005, IMPL-007, IMPL-008 |
| B     | Food & Beverage module. D Sams is the first deployment, not the module    | IMPL-009                                                                       |
| C     | Reporting and operational assurance for the core and for later industries | IMPL-010                                                                       |
| D     | AI, reusable by all three modules                                         | IMPL-011                                                                       |
| E     | Hospitality                                                               | IMPL-012                                                                       |
| F     | Construction                                                              | IMPL-013                                                                       |

| Done | BOMI-IMPL-016 | Operational PWA. Accepted. |
| Accepted | BOMI-IMPL-017 | Reusable Business Onboarding Foundation. **OWNER-ACCEPTED (C-18).** WP01→WP02→WP03→WP04 complete. See `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`. |
| Accepted | BOMI-IMPL-018 | Tenant activation and access administration (Milestone 1). **Owner-accepted 10 Dec 2026.** |
| Accepted | Milestone 2 | D Sams production tenant — `BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md` (10 Dec 2026). |
| Accepted | Milestone 3 | Pilot hardening programme — `BOMI-MVP-MILESTONE-3-OWNER-ACCEPTANCE-001.md` (10 Dec 2026). |
| Accepted | Milestone 4 | Register hygiene — `BOMI-MILESTONE-4-REGISTER-HYGIENE-REPORT-001.md` (10 Dec 2026). |

## Package register

| Package       | Name                                                                   | P20 stage                                               | P21                                   | Status                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ---------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| BOMI-IMPL-001 | Project reconstruction and engineering foundation                      | Stage 0                                                 | P21-M0–M4                             | Accepted 30 November 2026, with the hosted-CI exception                                                                                                                                                                                                                                                                                                            |
| BOMI-IMPL-002 | Identity, authentication and database session security                 | Stage 1 identity                                        | P21-M5, domain item 3                 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Exceptions in `BOMI-IMPL-002.md`                                                                                                                                                                                                                                                                                      |
| BOMI-IMPL-003 | Organisation, tenant hierarchy and delegated authority                 | Stage 1 remainder                                       | Domain item 2, and the rest of item 3 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Four conditions in `BOMI-IMPL-003.md`                                                                                                                                                                                                                                                                                 |
| BOMI-IMPL-006 | Evidence and audit foundation                                          | Stage 1 storage completion and Stage 2 evidence history | Domain item 4                         | ACCEPTED BY PROJECT OWNER, 30 November 2026. `evidence.read` is required for every original read. Conditions in `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                               |
| BOMI-IMPL-004 | Workforce, departments and teams                                       | Stage 2                                                 | Domain item 5                         | ACCEPTED BY PROJECT OWNER, 30 November 2026. A department update requires `workforce.read` and `workforce.manage_structure` at that node. Conditions in `BOMI-IMPL-004-ACCEPTANCE-REVIEW.md`                                                                                                                                                                       |
| BOMI-IMPL-005 | Workflow, tasks and approval controls                                  | Stage 2                                                 | Domain item 6                         | Accepted 30 November 2026                                                                                                                                                                                                                                                                                                                                          |
| BOMI-IMPL-007 | Financial integrity and financial operations                           | Stage 3                                                 | P21-M7, domain item 7                 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-007-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                                                    |
| BOMI-IMPL-008 | Procurement, inventory and shared assets                               | Stage 3                                                 | P21-M7, domain items 8 and 9          | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-008-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                                                    |
| BOMI-IMPL-009 | Food & Beverage industry module                                        | Stage 4                                                 | P21-M8, domain item 10                | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-009-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                                                    |
| BOMI-IMPL-010 | Reporting and operational assurance                                    | Stage 5                                                 | Domain item 11                        | ACCEPTED BY PROJECT OWNER, 1 December 2026. Six residuals remain open in `BOMI-IMPL-010-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                                      |
| BOMI-IMPL-011 | AI management intelligence and AI-assisted configuration               | Stage 6                                                 | Domain item 12                        | ACCEPTED BY PROJECT OWNER, 1 December 2026. Seven residuals remain open in `BOMI-IMPL-011-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                                    |
| BOMI-IMPL-012 | Hospitality industry module                                            | Stage 7                                                 | No P21 milestone                      | ACCEPTED AND CLOSED BY PROJECT OWNER, 2 December 2026. Eight residuals remain open in `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`                                                                                                                                                                                                                                         |
| BOMI-IMPL-013 | Construction industry module                                           | Stage 7                                                 | No P21 milestone                      | ACCEPTED BY PROJECT OWNER, 4 December 2026 (Release 1, P10 C1–C3 only). P10 C4–C12 remain deferred. Eight inherited residuals and bounded R9 remain open in `BOMI-IMPL-013.md`                                                                                                                                                                                     |
| BOMI-IMPL-014 | Platform Runtime Authentication, Core HTTP API and R9 Security Closure | Platform Operationalisation                             | P18 Core APIs                         | **ACCEPTED WITH RECORDED WP01 SECURITY EXCEPTION.** WP01 R9 hardening (`0014`) accepted partial; `hospitality_reference` `pg_trigger_depth` + `TEMP` exception remains; **R9 OPEN**; Supabase/Supavisor/PgBouncer verification outstanding. WP02 accepted; WP03 accepted. Eight inherited residuals open; `authority_limits` not enforced. See `BOMI-IMPL-014.md`. |
| BOMI-IMPL-015 | Business-Control and F&B Operational APIs                              | Platform Operationalisation                             | P11/P18; P20 Stage 3/4; P21-M7/M8     | **ACCEPTED.** 12 Business-Control + 9 F&B authorised POST APIs over accepted shared records; strict contracts; no PWA/new DB record; R9 + residuals unchanged. See `BOMI-IMPL-015.md`.                                                                                                                                                                             |
| BOMI-IMPL-016 | Operational PWA                                                        | Platform Operationalisation                             | P16; P18; P20 Stage 2/3/4             | **ACCEPTED.** Operational PWA + bounded read APIs; no offline sync or deployment. See `BOMI-IMPL-016.md`.                                                                                                                                                                                                                                                          |
| BOMI-IMPL-017 | Reusable Business Onboarding Foundation                                | Platform Operationalisation                             | P16/P18/P20 Stage 1                   | **OWNER-ACCEPTED (C-18, 7 Dec 2026).** WP01→WP02→WP03→WP04 complete; source `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md`. See `BOMI-IMPL-017.md`, `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`, `BOMI-IMPL-017-FINAL-SCOPE-RECONCILIATION-001.md`. Platform residuals open.                                                                                          |
| BOMI-IMPL-018 | Tenant activation and access administration                            | MVP launch / IMPL-017 Stage 2 slice                     | P18; P20 Stage 1 operationalise       | **OWNER-ACCEPTED (Milestone 1, 10 Dec 2026).** Evidence: handback, verification reports, `BOMI-IMPL-018-HOSTED-EXECUTION-EVIDENCE-001.md`, `BOMI-MVP-MILESTONE-1-OWNER-ACCEPTANCE-001.md`. **Milestone 2** (D Sams tenant) is active programme work — not an IMPL package. |

P20 section 9 uses a different M0–M8 series. P21 section 10 uses P21-M0–M9. This table cites the P21 series. It does not merge the two.

## Dependencies

IMPL-003 depends on accepted IMPL-002. It does not rebuild token verification or the database session.

IMPL-006 depends on IMPL-003, because evidence access uses the permission catalogue. It does not depend on workflow.

IMPL-004 depends on IMPL-003 and IMPL-006. IMPL-005 depends on IMPL-004 and IMPL-006. IMPL-007 depends on IMPL-003, IMPL-005, and IMPL-006. IMPL-008 depends on IMPL-007 and IMPL-006.

IMPL-009 depends on IMPL-008 and on the integration boundary recorded by the core packages. IMPL-010 depends on IMPL-009 for Food & Beverage reports, and on IMPL-007 and IMPL-008 for financial, inventory, and asset reports. Its model must also accept later Hospitality and Construction facts. IMPL-011 depends on IMPL-006 and IMPL-010. IMPL-012 depends on IMPL-011. IMPL-013 depends on IMPL-011 and on that same core. The IMPL-012 release condition is met: IMPL-012 was accepted on 2 December 2026. IMPL-013 does not depend on Hospitality screens.

IMPL-009, IMPL-012, and IMPL-013 must each apply the IMPL-003 grant check to every protected cross-module operation on their own tables. Acceptance of those packages requires that check. The trigger on `cross_module_operations` does not cover a later table by itself.

## Boundaries

IMPL-003 owns the tenant, legal entities, businesses, brands, branches, locations, module activation, the permission catalogue, delegated authority on those nodes, and audited cross-module grants. It does not own departments, teams, employment, projects, or the approval engine.

IMPL-004 owns departments, teams, employment, and assignment. A person can sit in a shared structure and in an industry structure. `user_accounts` stays the login identity.

IMPL-005 owns tasks, workflow, approvals, delegation, and separation-of-duties enforcement, plus the basic task and approval view from P20 Stage 2. On 30 November 2026 the owner added `access.manage_grants` at the exact scope, including the grant paths of the accepted IMPL-003, IMPL-004, and IMPL-006 packages, and required `workflow.read` for task-state visibility. The owner accepted the package the same day.

IMPL-006 owns capture, preservation, and access rules for evidence and audit. Originals stay distinct from later annotations. Assurance investigations and management reports stay in IMPL-010.

IMPL-007 owns the financial engine. Industry modules do not create a second ledger. A posted journal is the actual. An invoice, a payment, a budget, and a commitment are separate records. The package was accepted on 30 November 2026. Procurement, inventory, and assets stay in IMPL-008.

IMPL-008 owns procurement, stock, and the shared asset register. Stock and assets are separate sections. An asset has an owner, a location, a cost link, and evidence. Industry modules record use. Accommodation maintenance stays in Hospitality. Construction plant deployment stays in Construction. The package was accepted on 30 November 2026.

IMPL-009 owns the reusable Food & Beverage operation. Production and waste use the shared stock functions. A service settlement uses the shared ledger. D Sams configuration is a later deployment gate. The package was accepted on 30 November 2026 (at which point Hospitality and Construction had not yet been built).

IMPL-010 owns management reporting, exception review, evidence review, and assurance workflows. A report cites records and does not change them. It is not limited to Food & Beverage. The package was accepted on 1 December 2026. Six residuals remain open.

IMPL-011 owns both AI capabilities. An analysis cites records and keeps assumptions, uncertainty, and interpretation apart from a human review. A configuration proposal does not create organisation rows. The package was accepted on 1 December 2026 (prior to IMPL-012 Hospitality). Seven residuals remain open.

IMPL-012 owns accommodation. A room has no stored status. A reservation keeps its quoted amount, and a second overlapping reservation is refused. Check-out settles through the shared ledger and does not create a kitchen. The package was accepted on 2 December 2026 with eight residuals remaining open.

IMPL-013 owns construction project and site operations as defined by P10. Release 1 implements the P10 C1–C3 project and site control core: project and site configuration, scope and WBS, work packages and activities, schedule baselines, progress reporting and verification, and delays. P10 C4–C12 remain approved product scope and are deferred. **BOMI-IMPL-013 (Release 1, P10 C1–C3 only) was ACCEPTED BY PROJECT OWNER on 4 December 2026.** All eight inherited residuals remain open unchanged. **R9** remains recorded as a **bounded open platform residual**: Construction-specific resolver and validation-trigger exposure has been remediated (definer `EXECUTE` revoked from `PUBLIC` and `bomi_app`), and `013_construction_rls.sql` revokes database `TEMP` privileges, while inherited `SECURITY DEFINER` helpers still depend on the database `TEMP` privilege boundary (requiring database-owner execution of the `TEMP` revocation and no re-grant of `TEMP` to `PUBLIC`, `bomi_app`, or `bomi_login`); no new request-role marker or trusted-owner marker was introduced, and `authority_limits.enforcement` remains `not_enforced`. A hotel kitchen uses IMPL-009. Neither module copies the core.

## What this numbering does not add

D Sams Oven & Table is not a package. A deployment still needs its own owner approval, plus staging, HTTP APIs, and PWA operational readiness (`docs/implementation/deferred-scope-register.md` §4).

A staging Supabase project, the NestJS host, a private R2 bucket, and Vercel staging remain owner gates (`docs/implementation/BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md`). Production, live client data, payments, and CCTV remain a later owner gate (`DEC-023`).

**BOMI-IMPL-014** (`docs/implementation/BOMI-IMPL-014-SCOPE.md`) is **ACCEPTED WITH RECORDED WP01 SECURITY EXCEPTION.** WP02/WP03 accepted; WP01 accepted partial; R9 OPEN; no R9 closure. Its three independently verifiable boundaries are **WP01** R9 database security, **WP02** runtime authentication + authorised session, and **WP03** Core HTTP APIs + OpenAPI. Live R2 lifecycle, `pgmq` workers, operational PWA, Business-Control/Industry HTTP expansion, `authority_limits` activation, and cloud provisioning remain deferred. Every future implementation package must reconcile `docs/implementation/deferred-scope-register.md` on handback and acceptance (`completed`, `partially completed`, `remaining deferred`, `newly deferred`, `changed dependencies`, `changed risks/priorities`, `new owner decisions`). Deferred features (`P10 C4–C12`, full PWA/offline/R2-lifecycle/queue/monitoring operational capabilities, deferred F&B/Hospitality/AI runtime capabilities), retained residuals (`RES-1`–`8`, open `R9`, `authority_limits.enforcement = not_enforced`), owner gates, and deployment gates (`Staging`, `D Sams`, `Production`) are tracked separately in `docs/implementation/deferred-scope-register.md`.

The concurrent-implementation proposal in `BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` is not adopted.

## Traceability

| Package  | Planning sources                                                                   |
| -------- | ---------------------------------------------------------------------------------- |
| IMPL-001 | P19, P20 Stage 0, P21-M0–M4                                                        |
| IMPL-002 | P13, P14, P17, P20 Stage 1 identity, P21-M5                                        |
| IMPL-003 | P04, P05 organisation, P13, P17, P20 Stage 1                                       |
| IMPL-006 | P08 evidence and audit, P20 Stage 1 storage and Stage 2 history, P21 domain item 4 |
| IMPL-004 | P05 workforce, departments and teams, P20 Stage 2                                  |
| IMPL-005 | P03, P06, P20 Stage 2 workflows and basic dashboards                               |
| IMPL-007 | P02, P07, P20 Stage 3 finance                                                      |
| IMPL-008 | P07, P09-DEC-012, P10 and P11 asset engines, P20 Stage 3                           |
| IMPL-009 | P11, P20 Stage 4, P21-M8                                                           |
| IMPL-010 | P08 assurance, P12 reporting, P20 Stage 5                                          |
| IMPL-011 | P12 AI, P20 Stage 6                                                                |
| IMPL-012 | P09, P20 Stage 7                                                                   |
| IMPL-013 | P10, P20 Stage 7                                                                   |

**BOMI-IMPL-015** (`docs/implementation/BOMI-IMPL-015-SCOPE.md`; `docs/implementation/BOMI-IMPL-015.md`) is sequentially registered on demand and **ACCEPTED.** Scope is 12 authorised Business-Control POST APIs (Finance, Procurement, Inventory, Assets) + 9 F&B POST APIs (catalogue, service, production, waste, settlement), strict validation, existing shared records/functions, exact-node permissions/RLS, no new migration. **P11/P18 + P20 Stage 3/4 + P21-M7/M8**, not PWA. No unrelated deferred feature is reopened. R9 OPEN + recorded IMPL-014 `hospitality_reference` exception + eight inherited residuals + `authority_limits.enforcement=not_enforced` are unchanged. Operational PWA follows later; D Sams remains a separate deployment gate. See `docs/implementation/BOMI-IMPL-015-TEST-RESULTS.md`.

**BOMI-IMPL-016** (`docs/implementation/BOMI-IMPL-016-SCOPE.md`; `docs/implementation/BOMI-IMPL-016.md`) is sequentially registered and **ACCEPTED.** Operational PWA + bounded read APIs; accepted IMPL-001–015 unchanged; no D Sams/live DB/deployment. R9 OPEN + RES-1–RES-8 + `authority_limits.enforcement=not_enforced`; deferred offline sync and unrelated capabilities remain deferred.

**BOMI-IMPL-017** (`docs/implementation/BOMI-IMPL-017.md`; `docs/implementation/BOMI-REUSABLE-BUSINESS-ONBOARDING-STAGE-1-SCOPE-001.md`) is **OWNER-ACCEPTED (C-18, 7 December 2026)** as **Reusable Business Onboarding Foundation**. **WP01 ACCEPTED; WP02–WP04 OWNER-ACCEPTED** (individual acceptance records unchanged). Package: `BOMI-IMPL-017-C18-OWNER-ACCEPTANCE-001.md`. C-18 is **not** production-readiness certification. R9 OPEN + RES-1–RES-8 + `authority_limits.enforcement=not_enforced` + documented P1-001/P1-003/Playwright limitations. Accepted IMPL-001–016 unchanged.

**Frontend product experience + Workstream B (8 December 2026):** Implementation on `main` since `db0643f` (`673fb91`–`074c523` and later commits including R2 presign fix). **Not** a new IMPL acceptance. **Closure:** `BOMI-WORKSTREAM-B-FINAL-STATUS-AND-ACCEPTANCE-REPORT-001.md`; production evidence bytes **verified** (`BOMI-POST-R2-OPERATIONAL-STATUS-REPORT-001.md` §J–§K, `BOMI-EVIDENCE-MILESTONE-OWNER-ACCEPTANCE-RECORD-001.md`). **Still open:** customer Auth on Vercel, outbox worker hosted SQL, OTEL, operational visual grants, whole-B owner acceptance. **Workstream C (9 December 2026):** **CLOSED** for mandatory scope (owner mandate 9 Dec 2026 reaffirms closure; do not reopen). `origin/main` @ `dba221d` at C closure; evidence `BOMI-WORKSTREAM-C-CLOSURE-REPORT-001.md`. R9/RES/authority_limits unchanged.

**Workstream D mandatory shell (9 December 2026):** **CLOSED** for reusable industry ops HTTP/PWA shell — `BOMI-WORKSTREAM-D-MANDATORY-SHELL-CLOSURE-REPORT-001.md`. Production regression **25 passed**, 1 skipped. **G-INDUSTRY** pilot grants: `hosted-operational-grants-industry.mjs` + `g-industry-production-postflight.mjs`. **Not closed:** P09 H2–H10, P11 advanced, P10 **C4–C12**, D Sams gate, R9/RES/authority_limits.
