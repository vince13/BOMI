# Implementation register

Updated 30 November 2026, after the owner adopted the arrangement in `BOMI-IMPL-STRUCTURE-ARRANGEMENT-001.md`. This register traces P20 and P21. It does not replace those documents. It does not create P22.

Current execution pointer: **BOMI-IMPL-011**, accepted on 1 December 2026 with seven residuals remaining open. The acceptance review is `BOMI-IMPL-011-ACCEPTANCE-REVIEW.md`. BOMI-IMPL-010 was accepted on 1 December 2026 with six residuals remaining open. IMPL-012 is not started.

P10’s approval on 29 November 2026 closes the Construction blueprint gate. It does not move Hospitality or Construction ahead of Food & Beverage, reporting, or AI.

Package numbers are identifiers. Execution follows the order below, not the numeric order.

## Execution order

| Step | Package | Responsibility |
| --- | --- | --- |
| Done | BOMI-IMPL-001 | Engineering foundation |
| Done | BOMI-IMPL-002 | Identity, authentication, and database session |
| Done | BOMI-IMPL-003 | Organisation, activation, permissions, and cross-module grants. Accepted 30 November 2026 |
| Done | BOMI-IMPL-006 | Evidence and audit foundation. Accepted 30 November 2026 |
| Done | BOMI-IMPL-004 | Workforce, departments, and teams. Accepted 30 November 2026 |
| Done | BOMI-IMPL-005 | Workflow, tasks, approvals, and separation of duties. Accepted 30 November 2026 |
| Done | BOMI-IMPL-007 | Financial integrity. Accepted 30 November 2026 |
| Done | BOMI-IMPL-008 | Procurement, inventory, and the shared asset register. Accepted 30 November 2026 |
| Done | BOMI-IMPL-009 | Food & Beverage module. Accepted 30 November 2026 |
| Gate | D Sams Oven & Table | First deployment of that module. Not a package |
| Done | BOMI-IMPL-010 | Reporting and operational assurance. Accepted 1 December 2026. Six residuals remain open |
| Done | BOMI-IMPL-011 | AI management intelligence and AI-assisted configuration. Accepted 1 December 2026. Seven residuals remain open |
| 10 | BOMI-IMPL-012 | Hospitality module. Not started |
| 11 | BOMI-IMPL-013 | Construction module |

IMPL-006 keeps its number and runs before IMPL-004. IMPL-013 is released after IMPL-012. Its technical dependency is the shared core and the Stage 7 entry gate, not Hospitality’s screens.

## DEC-024

Approved by the project owner on 30 November 2026. Design is concurrent. Implementation is sequential. This register’s execution order is how that decision is carried out. It does not amend the P20 or P21 texts.

| Stage | Work | Packages |
| --- | --- | --- |
| A | Universal platform, reusable by all three industries | IMPL-001, IMPL-002, IMPL-003, IMPL-006, IMPL-004, IMPL-005, IMPL-007, IMPL-008 |
| B | Food & Beverage module. D Sams is the first deployment, not the module | IMPL-009 |
| C | Reporting and operational assurance for the core and for later industries | IMPL-010 |
| D | AI, reusable by all three modules | IMPL-011 |
| E | Hospitality | IMPL-012 |
| F | Construction | IMPL-013 |

## Package register

| Package | Name | P20 stage | P21 | Status |
| --- | --- | --- | --- | --- |
| BOMI-IMPL-001 | Project reconstruction and engineering foundation | Stage 0 | P21-M0–M4 | Accepted 30 November 2026, with the hosted-CI exception |
| BOMI-IMPL-002 | Identity, authentication and database session security | Stage 1 identity | P21-M5, domain item 3 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Exceptions in `BOMI-IMPL-002.md` |
| BOMI-IMPL-003 | Organisation, tenant hierarchy and delegated authority | Stage 1 remainder | Domain item 2, and the rest of item 3 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Four conditions in `BOMI-IMPL-003.md` |
| BOMI-IMPL-006 | Evidence and audit foundation | Stage 1 storage completion and Stage 2 evidence history | Domain item 4 | ACCEPTED BY PROJECT OWNER, 30 November 2026. `evidence.read` is required for every original read. Conditions in `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-004 | Workforce, departments and teams | Stage 2 | Domain item 5 | ACCEPTED BY PROJECT OWNER, 30 November 2026. A department update requires `workforce.read` and `workforce.manage_structure` at that node. Conditions in `BOMI-IMPL-004-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-005 | Workflow, tasks and approval controls | Stage 2 | Domain item 6 | Accepted 30 November 2026 |
| BOMI-IMPL-007 | Financial integrity and financial operations | Stage 3 | P21-M7, domain item 7 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-007-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-008 | Procurement, inventory and shared assets | Stage 3 | P21-M7, domain items 8 and 9 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-008-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-009 | Food & Beverage industry module | Stage 4 | P21-M8, domain item 10 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Conditions in `BOMI-IMPL-009-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-010 | Reporting and operational assurance | Stage 5 | Domain item 11 | ACCEPTED BY PROJECT OWNER, 1 December 2026. Six residuals remain open in `BOMI-IMPL-010-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-011 | AI management intelligence and AI-assisted configuration | Stage 6 | Domain item 12 | ACCEPTED BY PROJECT OWNER, 1 December 2026. Seven residuals remain open in `BOMI-IMPL-011-ACCEPTANCE-REVIEW.md` |
| BOMI-IMPL-012 | Hospitality industry module | Stage 7 | No P21 milestone | Proposed. Not authorised |
| BOMI-IMPL-013 | Construction industry module | Stage 7 | No P21 milestone | Proposed. Not authorised |

P20 section 9 uses a different M0–M8 series. P21 section 10 uses P21-M0–M9. This table cites the P21 series. It does not merge the two.

## Dependencies

IMPL-003 depends on accepted IMPL-002. It does not rebuild token verification or the database session.

IMPL-006 depends on IMPL-003, because evidence access uses the permission catalogue. It does not depend on workflow.

IMPL-004 depends on IMPL-003 and IMPL-006. IMPL-005 depends on IMPL-004 and IMPL-006. IMPL-007 depends on IMPL-003, IMPL-005, and IMPL-006. IMPL-008 depends on IMPL-007 and IMPL-006.

IMPL-009 depends on IMPL-008 and on the integration boundary recorded by the core packages. IMPL-010 depends on IMPL-009 for Food & Beverage reports, and on IMPL-007 and IMPL-008 for financial, inventory, and asset reports. Its model must also accept later Hospitality and Construction facts. IMPL-011 depends on IMPL-006 and IMPL-010. IMPL-012 depends on IMPL-011. IMPL-013 depends on IMPL-011 and on that same core. It is released after IMPL-012 is accepted. It does not depend on Hospitality screens.

IMPL-009, IMPL-012, and IMPL-013 must each apply the IMPL-003 grant check to every protected cross-module operation on their own tables. Acceptance of those packages requires that check. The trigger on `cross_module_operations` does not cover a later table by itself.

## Boundaries

IMPL-003 owns the tenant, legal entities, businesses, brands, branches, locations, module activation, the permission catalogue, delegated authority on those nodes, and audited cross-module grants. It does not own departments, teams, employment, projects, or the approval engine.

IMPL-004 owns departments, teams, employment, and assignment. A person can sit in a shared structure and in an industry structure. `user_accounts` stays the login identity.

IMPL-005 owns tasks, workflow, approvals, delegation, and separation-of-duties enforcement, plus the basic task and approval view from P20 Stage 2. On 30 November 2026 the owner added `access.manage_grants` at the exact scope, including the grant paths of the accepted IMPL-003, IMPL-004, and IMPL-006 packages, and required `workflow.read` for task-state visibility. The owner accepted the package the same day.

IMPL-006 owns capture, preservation, and access rules for evidence and audit. Originals stay distinct from later annotations. Assurance investigations and management reports stay in IMPL-010.

IMPL-007 owns the financial engine. Industry modules do not create a second ledger. A posted journal is the actual. An invoice, a payment, a budget, and a commitment are separate records. The package was accepted on 30 November 2026. Procurement, inventory, and assets stay in IMPL-008.

IMPL-008 owns procurement, stock, and the shared asset register. Stock and assets are separate sections. An asset has an owner, a location, a cost link, and evidence. Industry modules record use. Accommodation maintenance stays in Hospitality. Construction plant deployment stays in Construction. The package was accepted on 30 November 2026.

IMPL-009 owns the reusable Food & Beverage operation. Production and waste use the shared stock functions. A service settlement uses the shared ledger. D Sams configuration is a later deployment gate. The package was accepted on 30 November 2026. Hospitality and Construction are not built.

IMPL-010 owns management reporting, exception review, evidence review, and assurance workflows. A report cites records and does not change them. It is not limited to Food & Beverage. The package was accepted on 1 December 2026. Six residuals remain open.

IMPL-011 owns both AI capabilities. An analysis cites records and keeps assumptions, uncertainty, and interpretation apart from a human review. A configuration proposal does not create organisation rows. The package was accepted on 1 December 2026. Seven residuals remain open. Hospitality is not started.

IMPL-012 owns accommodation. IMPL-013 owns construction project and site operations as defined by P10. A hotel kitchen uses IMPL-009. Neither module copies the core.

## What this numbering does not add

D Sams Oven & Table is not a package. A deployment still needs its own owner approval.

A staging Supabase project, the NestJS host, a private R2 bucket, and Vercel staging remain owner gates. Production, live client data, payments, and CCTV remain a later owner gate.

The concurrent-implementation proposal in `BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` is not adopted.

## Traceability

| Package | Planning sources |
| --- | --- |
| IMPL-001 | P19, P20 Stage 0, P21-M0–M4 |
| IMPL-002 | P13, P14, P17, P20 Stage 1 identity, P21-M5 |
| IMPL-003 | P04, P05 organisation, P13, P17, P20 Stage 1 |
| IMPL-006 | P08 evidence and audit, P20 Stage 1 storage and Stage 2 history, P21 domain item 4 |
| IMPL-004 | P05 workforce, departments and teams, P20 Stage 2 |
| IMPL-005 | P03, P06, P20 Stage 2 workflows and basic dashboards |
| IMPL-007 | P02, P07, P20 Stage 3 finance |
| IMPL-008 | P07, P09-DEC-012, P10 and P11 asset engines, P20 Stage 3 |
| IMPL-009 | P11, P20 Stage 4, P21-M8 |
| IMPL-010 | P08 assurance, P12 reporting, P20 Stage 5 |
| IMPL-011 | P12 AI, P20 Stage 6 |
| IMPL-012 | P09, P20 Stage 7 |
| IMPL-013 | P10, P20 Stage 7 |
