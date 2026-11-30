# Implementation register

Updated 30 November 2026. This register follows the approved P20 stages and P21 milestones. It does not replace those documents. It does not create P22.

Current execution pointer: **BOMI-IMPL-003**, specification only. Implementation is not authorised.

P10’s approval on 29 November 2026 closes the Construction blueprint gate. It does not move Hospitality or Construction ahead of Food & Beverage, reporting, or AI.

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

IMPL-009 depends on IMPL-008. IMPL-010 depends on IMPL-009 for the F&B reports in P20 Stage 5, and on IMPL-007 and IMPL-008 for the financial and inventory reports. IMPL-011 depends on IMPL-006 and IMPL-010. IMPL-012 and IMPL-013 depend on IMPL-011, because P20 places industry expansion after AI readiness. They also use the same core as IMPL-009. They are not scheduled beside it.

## What this numbering does not add

D Sams Oven & Table is not a package. P20 section 5 makes it the first F&B deployment configuration after the reusable module. A deployment still needs its own owner approval. No IMPL number is assigned to it here.

A staging Supabase project, the NestJS host, a private R2 bucket, and Vercel staging remain owner gates. They are not packages. Production, live client data, payments, and CCTV remain a later owner gate.

The concurrent-industry proposal in `BOMI-MASTER-ROADMAP-RECONCILIATION-001.md` is not adopted.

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
