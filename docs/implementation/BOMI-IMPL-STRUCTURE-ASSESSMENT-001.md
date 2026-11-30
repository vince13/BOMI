# Implementation structure assessment

Date: 30 November 2026. Status: **adopted the same day**. The controlling arrangement is `BOMI-IMPL-STRUCTURE-ARRANGEMENT-001.md` and `implementation-register.md`. The assessment below is the recommendation as it was written.

This report does not replace `implementation-register.md`. It does not amend P09–P21. It does not rewrite DEC-024. It does not authorise coding.

P09, P10, P11, and P12 remain the industry and intelligence blueprints. P20 remains the implementation sequence. P21 remains the engineering and acceptance framework. The IMPL packages only execute that plan.

## What is already settled

| Package | What was accepted | What it does not finish |
| --- | --- | --- |
| IMPL-001 | Engineering foundation, the first tenant tables, and row-level security | P20 Stage 1 organisation, roles, and the evidence foundation |
| IMPL-002 | HS256 verification and one authorised database session | A live Supabase project, JWKS, and the five recorded exceptions |

Those two numbers stay. P21 once illustrated different package names. Those illustrations are not a reason to renumber accepted work.

The agreed order for everything after them is P20 sections 3 and 4, confirmed by P21 section 5:

1. Finish the shared platform.
2. Implement Food & Beverage and validate it with D Sams as a deployment, not as the module.
3. Implement reporting and operational assurance for the core and for Food & Beverage, in a form the later modules can use.
4. Implement AI.
5. Implement Hospitality, then Construction, as P20 Stage 7. Do not build them beside Food & Beverage.

P21 section 5 gives the engineering order inside that platform:

| Order | Domain |
| --- | --- |
| 2 | Tenant and organisation |
| 3 | Identity and permissions. The session portion is already accepted in IMPL-002 |
| 4 | Audit and evidence |
| 5 | Workforce |
| 6 | Workflow |
| 7 | Finance |
| 8 | Procurement |
| 9 | Inventory |
| 10 | Food & Beverage |
| 11 | Reporting |
| 12 | AI |

Hospitality and Construction follow as the expansion workstreams. P21 has no milestone numbers for them.

## Verdict

The industry sequence is well structured. Food & Beverage, then reporting, then AI, then Hospitality, then Construction matches P20 and DEC-024.

The shared-platform packages are only partly well structured. IMPL-003 is the right next package, and its boundary is too wide. IMPL-006 is in the right family and in the wrong place. IMPL-008 is the right pairing. IMPL-012 and IMPL-013 are the right modules, with one dependency that P20 does not require.

No package from IMPL-003 onward should be renumbered. The correction is scope and execution order.

## Package by package

### IMPL-003 — keep, and narrow before approval

This is the right next specification. P20 Stage 1 still owes legal entities, businesses, brands, branches, locations, the organisation hierarchy, and the role catalogue. IMPL-002 did not build those.

The current draft also does three things P20 places later:

- Departments are a Stage 2 deliverable, with teams. They belong with workforce in IMPL-004.
- A project scope is easy to mistake for the Construction project register. P10 keeps permanent organisation separate from temporary projects. IMPL-003 should not build projects.
- Separation of duties can be named in the permission catalogue. The engine that enforces an approval is IMPL-005.

What should stay in IMPL-003:

- Many legal entities, businesses, brands, branches, and locations under one tenant.
- A business that is not limited to one industry.
- Activation of Food & Beverage, Hospitality, Construction, or any combination, on an organisational node. No activation record means the module is off.
- The role and permission catalogue, including duties that will later be industry-specific.
- Delegated authority on the nodes this package actually creates.
- An explicit, audited grant before one module may read or change another. Activation alone is not that grant.
- History of organisational, activation, and access changes.
- Row-level security on the new tables, using the IMPL-002 session.

That shape leaves a place for IMPL-004 to attach the same person to a shared structure and to an industry structure without copying the person.

IMPL-003 is not ready for coding until the owner accepts this narrower specification.

### IMPL-004 — well placed, once departments move here

Workforce after organisation matches P21 item 5 and P20 Stage 2. The package should own departments, teams, employment records, and assignment. It must not assume one industry per person. It must not copy the login account. `user_accounts` remains identity.

### IMPL-005 — well placed

Workflow, tasks, approvals, delegation, and separation-of-duties enforcement come after workforce. That is P21 item 6. Basic visibility of tasks and approvals can be built here. That is the “basic dashboards” line in P20 Stage 2. It is not IMPL-010.

### IMPL-006 — right subject, wrong position

The register puts evidence after workflow and makes it depend on IMPL-005. P21 puts audit and evidence at item 4, before workforce, finance, and every industry module. P20 Stage 1 already asked for the audit and evidence-storage foundation. IMPL-001 stored the first evidence table and a presign adapter. It did not finish capture, preservation, or access rules.

IMPL-006 should be the evidence and audit foundation: original records preserved, access following permission, and history that later packages write to. Assurance workflows, investigations, and management reporting stay in IMPL-010, where P20 Stage 5 puts them.

Recommended execution order, without changing the number:

IMPL-003, then IMPL-006, then IMPL-004, then IMPL-005, then IMPL-007.

Finance, procurement, and the industry modules then depend on that evidence foundation. They should not wait for the assurance workflows.

### IMPL-007 — well placed

Finance is its own package. That matches P21 item 7 and P07. It depends on organisation, approvals, and the evidence foundation. It does not contain an industry ledger. P09 already says Hospitality must not create one.

### IMPL-008 — keep procurement and inventory together

P21 lists procurement and inventory as items 8 and 9. P20 Stage 3 has one exit: a procurement-to-payment workflow and a stock movement that can be traced, authorised, and reconciled. Splitting them would break that exit across two acceptances. Keep one package, with two clear sections.

Assets are the gap. P09, P10, P11, and the master core list treat asset management as a universal engine, separate from stock. No P20 stage gives it a package. Putting kitchen equipment into Food & Beverage, room maintenance into Hospitality, and plant into Construction would create three registers.

Recommended placement: a shared asset section inside IMPL-008, beside inventory, not inside it. An asset has an owner, a location, a cost link, and evidence. Stock movements remain inventory. Industry modules record how they use the asset. They do not each invent the register. This needs an owner decision because it widens IMPL-008. It is not a reason to add IMPL-014 or to start Construction early.

### IMPL-009 — well placed

The reusable Food & Beverage module comes after the shared platform. Its scope stays P11: recipes, production, kitchen, restaurant, catering, and distribution. D Sams products, prices, departments, and recipes are a later deployment configuration. They are not part of this package.

Before this package starts, the core packages need a written integration boundary: how a module posts to finance, inventory, evidence, and workflow, and what Hospitality or Construction may later exchange with Food & Beverage. IMPL-003’s grant is only the permission half. The contract is not a new package and not a new P-phase.

### IMPL-010 — well placed, with one boundary

Reporting and operational assurance come after Food & Beverage, as P20 Stage 5. The model has to accept Hospitality and Construction facts later. It must not be a Food & Beverage report set with other industries bolted on.

Stage 2 basic dashboards stay in IMPL-005. IMPL-010 is management reporting, exception review, evidence review, and assurance workflows.

### IMPL-011 — well placed

AI comes after records, permissions, evidence, and reporting. It explains and recommends. It does not approve, post, or alter original evidence. That is P12 and P20 Stage 6. The capability has to be reusable by all three industries, which is a design rule now and an implementation rule when this package starts.

### IMPL-012 and IMPL-013 — right modules, one dependency to relax

Hospitality is P09. Construction is P10. Both stay after AI. Neither is built in parallel with Food & Beverage. Their release order can remain Hospitality, then Construction, because that is the order P20 lists and the order DEC-024 recorded.

The register currently says IMPL-013 depends on IMPL-012. P20 does not say Construction is technically unable to start until Hospitality has been accepted. Construction’s technical dependencies are the shared core, the integration boundary, and the Stage 7 entry gate. P10 approval has already closed the blueprint gate. It did not move the stage.

Recommended rule: release them in that order, one acceptance at a time. Do not record a technical dependency from Construction onto Hospitality screens.

## Recommended execution map

| Step | Package | Do this | Leave this out |
| --- | --- | --- | --- |
| Done | IMPL-001 | Foundation | Industries, production |
| Done | IMPL-002 | Identity and session | Live Supabase, JWKS |
| Next | IMPL-003 | Organisation, activation, permissions, grants | Departments, projects, approval execution |
| Then | IMPL-006 | Evidence and audit foundation | Assurance investigations and management reports |
| Then | IMPL-004 | Workforce, departments, teams | Industry duty screens |
| Then | IMPL-005 | Workflow, approvals, separation of duties, basic task visibility | The reporting product |
| Then | IMPL-007 | Finance | Industry ledgers |
| Then | IMPL-008 | Procurement, inventory, and a shared asset section if approved | Industry stock behaviour |
| Then | IMPL-009 | Food & Beverage module | D Sams configuration |
| Gate | D Sams | First deployment, under its own approval | A package number |
| Then | IMPL-010 | Reporting and assurance | An F&B-only reporting model |
| Then | IMPL-011 | AI | Autonomous decisions |
| Then | IMPL-012 | Hospitality | Kitchen and bakery operations |
| Then | IMPL-013 | Construction | A second core |

## Decisions required before the register changes

1. Accept the narrower IMPL-003 boundary above.
2. Accept executing IMPL-006 before IMPL-004 without renumbering it.
3. Decide whether the shared asset register is a section of IMPL-008.
4. Confirm that IMPL-013 follows IMPL-012 as a release order, not as a technical dependency.

Until those decisions are recorded, the current register remains the trace, and this report remains advice. IMPL-003 coding stays unauthorised.
