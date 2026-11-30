# Implementation register

Updated 30 November 2026. This register follows the approved P20 stages and P21 milestones. It does not replace those documents. It does not create P22.

Current execution pointer: **BOMI-IMPL-003**, specification only. Implementation is not authorised.

P10’s approval on 29 November 2026 closes the Construction blueprint gate. It does not move Hospitality or Construction ahead of Food & Beverage, reporting, or AI.

## DEC-024 — implementation structure

Approved by the project owner on 30 November 2026. Traceability: P20 stages 0–7 and priority classes P0–P6, P21 milestones M0–M9, and the master execution sequence. This decision does not amend those texts.

Design is concurrent. Implementation is sequential.

Food & Beverage, Hospitality, and Construction are considered together while the Universal Management Core, domain boundaries, shared services, data ownership, permissions, workflows, reporting, and integration interfaces are designed. Their engineering, validation, and release stay in the P20 order:

| Stage | Work | Packages |
| --- | --- | --- |
| A | Universal platform and management foundations, reusable by all three industries | IMPL-001 through IMPL-008 |
| B | Food & Beverage module. D Sams Oven & Table is the first deployment, not the module | IMPL-009 |
| C | Reporting and operational assurance for the core and for Food & Beverage, without an architecture that only fits Food & Beverage | IMPL-010 |
| D | AI management intelligence, reusable by all three modules | IMPL-011 |
| E | Hospitality module, on the same core and the same integration contracts | IMPL-012 |
| F | Construction module, on the same core and the same integration contracts | IMPL-013 |

Considering Hospitality and Construction in the architecture is not permission to build them beside Food & Beverage. Each industry package still waits for owner acceptance of the preceding stage. There is one core, not a core per industry.

| Package | Name | P20 stage | P21 milestone | Status |
| --- | --- | --- | --- | --- |
| BOMI-IMPL-001 | Project reconstruction and engineering foundation | Stage 0 | M0–M4 | Accepted 30 November 2026, with the hosted-CI exception on the approval register |
| BOMI-IMPL-002 | Identity, authentication and database session security | Stage 1, identity and tenant enforcement | M5 | ACCEPTED BY PROJECT OWNER, 30 November 2026. Exceptions in `BOMI-IMPL-002.md` |
| BOMI-IMPL-003 | Organisation, tenant hierarchy and delegated authority | Stage 1 remainder | M6, organisation and authority | Specification prepared. Not authorised to implement |
| BOMI-IMPL-004 | Workforce and personnel management | Stage 2 | M6 | Proposed. Not authorised |
| BOMI-IMPL-005 | Workflow, tasks and approval controls | Stage 2 | M6 | Proposed. Not authorised |
| BOMI-IMPL-006 | Evidence, audit and operational assurance foundations | Stage 1 storage completion and Stage 2 evidence history | M6, P08 foundations | Proposed. Not authorised |
| BOMI-IMPL-007 | Financial integrity and financial operations | Stage 3 | M7 | Proposed. Not authorised |
| BOMI-IMPL-008 | Procurement and inventory | Stage 3 | M7 | Proposed. Not authorised |
| BOMI-IMPL-009 | Food & Beverage industry module | Stage 4 | M8 | Proposed. Not authorised |
| BOMI-IMPL-010 | Reporting and operational assurance | Stage 5 | M9, reporting and assurance | Proposed. Not authorised |
| BOMI-IMPL-011 | AI management intelligence and AI-assisted configuration | Stage 6 | After reliable records exist | Proposed. Not authorised |
| BOMI-IMPL-012 | Hospitality industry module | Stage 7 | Expansion after Stage 6 | Proposed. Not authorised |
| BOMI-IMPL-013 | Construction industry module | Stage 7 | Expansion after Stage 6 | Proposed. Not authorised |

## Dependencies

IMPL-003 depends on accepted IMPL-002 and does not rebuild token verification or the database session.

IMPL-004 depends on IMPL-003. IMPL-005 depends on IMPL-004. IMPL-006 depends on IMPL-002 and IMPL-005 for duty-based review. IMPL-007 depends on IMPL-003 and IMPL-005. IMPL-008 depends on IMPL-006 and IMPL-007.

IMPL-009 depends on IMPL-008 and on integration boundaries that already name Hospitality and Construction. IMPL-010 depends on IMPL-009 for the Food & Beverage reports in P20 Stage 5, and on IMPL-007 and IMPL-008 for the financial and inventory reports. Its model must also accept later Hospitality and Construction facts. IMPL-011 depends on IMPL-006 and IMPL-010. IMPL-012 depends on IMPL-011. IMPL-013 depends on IMPL-012. P20 places both after AI readiness. They use the same core as IMPL-009. They are not built beside it.

## What this numbering does not add

D Sams Oven & Table is not a package. P20 section 5 makes it the first F&B deployment configuration after the reusable module. A deployment still needs its own owner approval. No IMPL number is assigned to it here.

A staging Supabase project, the NestJS host, a private R2 bucket, and Vercel staging remain owner gates. They are not packages. Production, live client data, payments, and CCTV remain a later owner gate.

The concurrent-implementation proposal in `BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` is not adopted. DEC-024 is the design rule that replaces it. It does not adopt that proposal's parallel build.

## Core and industry ownership

These capabilities belong to the Universal Management Core. Industry packages use them and do not copy them:

- Identity, tenant isolation, and session security.
- Organisation hierarchy, legal entities, businesses, brands, branches, sites, and locations.
- Activation of one, two, or three industry modules on an organisational node.
- Shared workforce structure. Industry-specific duties extend it.
- Role and resource permissions, delegated authority, and separation of duties.
- Finance, budgets, transactions, and reconciliation.
- Procurement and suppliers.
- Inventory and stock ownership.
- Tasks, workflows, and approvals.
- Documents, evidence, and audit.
- Reporting and management intelligence.
- The contract by which one module may read or write another module's facts.

These capabilities stay inside the industry module that owns the operation:

- Food & Beverage: recipes, production, kitchen service, catering, and distribution.
- Hospitality: reservations, rooms, front desk, housekeeping, guests, and accommodation maintenance.
- Construction: project controls, site progress, site materials use, plant deployment, and construction cost records defined by P10.

A hotel restaurant is both modules. Hospitality does not own the kitchen. Food & Beverage does not own the rooms. A construction firm with accommodation uses both modules on one core. A group may separate or consolidate operational and financial records across legal entities. A tenant is not one business, one legal entity, one industry, or one location.

## Open questions

These are not resolved by DEC-024.

P20 and P21 do not themselves require the three industry boundaries to be designed before the first module is built. P21 milestones stop at M9 and do not name Hospitality or Construction. DEC-024 adds that design rule. The P20 and P21 texts were not edited.

No written integration contract yet says which facts Food & Beverage, Hospitality, and Construction may exchange, or how a module posts into finance, inventory, evidence, or workflow. IMPL-003 specifies only the authorisation grant. Those contracts are required before IMPL-009 is implemented. They are not a new planning phase and they are not a package.

Assets, equipment, and maintenance are not owned by one package. Inventory ownership is IMPL-008. Accommodation maintenance is Hospitality. Construction plant and site equipment are IMPL-013. A shared asset register, with cost, location, and evidence, has no package. That gap is for the owner to place. It is not a reason to start Hospitality or Construction early.

## Traceability

| Package | Planning sources |
| --- | --- |
| IMPL-001 | P19, P20 Stage 0, P21-WP01, P21-M0–M4 |
| IMPL-002 | P13, P14, P17, P20 Stage 1 identity and tenant enforcement, P21-M5 |
| IMPL-003 | P04, P05 organisation, P13, P14, P17, P20 Stage 1 organisation and roles |
| IMPL-004 | P05 workforce, P20 Stage 2 |
| IMPL-005 | P03, P06, P20 Stage 2 |
| IMPL-006 | P08, P20 Stage 1 evidence storage and Stage 2 evidence history |
| IMPL-007 | P02, P07, P20 Stage 3 finance |
| IMPL-008 | P07, P20 Stage 3 procurement and inventory |
| IMPL-009 | P11, P20 Stage 4, P21-M8 |
| IMPL-010 | P08 assurance, P12 reporting, P20 Stage 5, P21-M9 |
| IMPL-011 | P12 AI, P20 Stage 6 |
| IMPL-012 | P09, P20 Stage 7 |
| IMPL-013 | P10, P20 Stage 7 |
