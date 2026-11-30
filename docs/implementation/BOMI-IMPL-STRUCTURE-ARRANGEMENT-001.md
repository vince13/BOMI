# Implementation arrangement

Date: 30 November 2026. Status: **recorded**. The owner instructed that the assessment be applied. This file states the arrangement now in force. P09–P21 were not amended. No package was renumbered. No code was written.

The controlling package list is `implementation-register.md`. The recommendation it applies is `BOMI-IMPL-STRUCTURE-ASSESSMENT-001.md`.

## What changed

The industry order was already right: shared platform, Food & Beverage, reporting, AI, Hospitality, then Construction. Four corrections were made inside that order.

1. IMPL-003 was narrowed. It keeps the tenant, legal entities, businesses, brands, branches, locations, industry activation, the permission catalogue, delegated authority on those nodes, and audited cross-module grants. Departments, teams, employment, projects, and approval execution moved out.
2. IMPL-006 keeps its number and moves in front of workforce. It is the evidence and audit foundation. Assurance investigations and management reporting stay in IMPL-010.
3. IMPL-008 keeps procurement and inventory together and gains a separate shared asset section. Industry modules record use. They do not each create an asset register.
4. IMPL-013 is released after IMPL-012. Its technical dependency is the shared core and the Stage 7 entry gate, not Hospitality’s screens.

## Execution order now in force

| Step | Package | Status |
| --- | --- | --- |
| Done | IMPL-001 Engineering foundation | Accepted |
| Done | IMPL-002 Identity and database session | Accepted, with the five recorded exceptions |
| Next | IMPL-003 Organisation, activation, permissions, grants | Narrowed specification. Coding not authorised |
| 2 | IMPL-006 Evidence and audit foundation | Proposed |
| 3 | IMPL-004 Workforce, departments, and teams | Proposed |
| 4 | IMPL-005 Workflow, approvals, and separation of duties | Proposed |
| 5 | IMPL-007 Finance | Proposed |
| 6 | IMPL-008 Procurement, inventory, and shared assets | Proposed |
| 7 | IMPL-009 Food & Beverage module | Proposed |
| Gate | D Sams Oven & Table deployment | Not a package |
| 8 | IMPL-010 Reporting and operational assurance | Proposed |
| 9 | IMPL-011 AI | Proposed |
| 10 | IMPL-012 Hospitality | Proposed |
| 11 | IMPL-013 Construction | Proposed |

## Why this matches P20 and P21

P21 domain item 4 places audit and evidence before workforce, finance, and the industry modules. The register had placed IMPL-006 after workflow. The new order follows P21 without giving evidence a new number.

P20 Stage 1 lists legal entities, brands, branches, and locations. It lists departments and teams in Stage 2. IMPL-003 now stops at the Stage 1 boundary. IMPL-004 takes the Stage 2 organisation of people.

P20 Stage 3 has one exit for procurement-to-payment and stock. Those stay in one package. The asset register sits beside stock because P09, P10, and P11 already treat assets as a universal engine, and no stage had given that engine a package.

P20 Stage 7 lists Hospitality and Construction together, Hospitality first. Releasing Construction after Hospitality keeps that list. Removing the technical dependency keeps Construction from waiting on hotel screens.

## What was not changed

P09–P21, DEC-024’s text, the accepted status of IMPL-001 and IMPL-002, and the IMPL-002 exceptions. D Sams remains a deployment gate. Staging and production remain owner gates. The unadopted concurrent-build proposal remains unadopted.

IMPL-003 coding is still not authorised. The next act is owner review of the narrowed specification.
