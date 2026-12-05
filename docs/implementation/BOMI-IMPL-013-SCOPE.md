# BOMI-IMPL-013 — Construction scope confirmation

Status: **SCOPE CONFIRMED 3 DECEMBER 2026. ACCEPTED 4 DECEMBER 2026 (P10 C1–C3 ONLY).**

Date: 2 December 2026. Confirmed: 3 December 2026. Accepted: 4 December 2026.

Authority: the project owner authorised BOMI-IMPL-013 on 2 December 2026, subject to its approved scope and implementation controls, confirmed the Release 1 scope recorded here without amendment on 3 December 2026, and accepted the implemented P10 C1–C3 package on 4 December 2026. P10 — Construction Industry Blueprint was approved on 29 November 2026. BOMI-IMPL-012 was accepted and closed on 2 December 2026. This document records the confirmed scope, dependencies, architecture, and acceptance criteria. The implementation, verification, and acceptance record are reported in `BOMI-IMPL-013.md`.

## 1. Decision requested

The owner is asked to confirm or adjust one decision:

> **BOMI-IMPL-013 Release 1 implements the P10 construction project and site control core: stages C1, C2, and C3. P10 stages C4–C12 remain approved product scope but are not implemented by this package.**

The owner confirmed this decision without amendment on 3 December 2026 and authorised implementation.

The recommended scope is deliberately a coherent core, in the same way IMPL-012 implemented accommodation rather than every P09 capability. It is large enough to establish construction as a real module, and small enough to review and verify in one package.

If the owner confirms this scope, implementation proceeds in the order in section 6. If the owner wants a different slice, the scope section changes before any migration is written.

## 2. Scope confirmation

### 2.1 In scope — Release 1

P10 stage C1 — construction organisation, project, and site configuration.

| Capability                                                                                                                            | Release 1 record                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Project identity, client label, contracting node, project type, location, description, contract type, proposed dates, project manager | `construction_projects`                                                           |
| Proposed project distinguished from an authorised project, without a second approval engine                                           | `construction_project_authorisations` citing an approved `workflow_decisions` row |
| Project scope, controlled scope versions, and preservation of the original approved scope                                             | `construction_scope_versions`                                                     |
| Multiple sites per project, including a site location and access note                                                                 | `construction_sites`                                                              |

P10 stage C2 — project scope, WBS, and activity management.

| Capability                                                                                  | Release 1 record                     |
| ------------------------------------------------------------------------------------------- | ------------------------------------ |
| Configurable work breakdown structure, not one universal construction hierarchy             | `construction_wbs_nodes`             |
| Work packages as manageable units of scope                                                  | `construction_work_packages`         |
| Activities and tasks with planned dates, duration, progress method, and acceptance criteria | `construction_activities`            |
| Activity dependencies, initially finish-to-start with an optional lag                       | `construction_activity_dependencies` |

P10 stage C3 — schedule and progress monitoring.

| Capability                                                                               | Release 1 record                      |
| ---------------------------------------------------------------------------------------- | ------------------------------------- |
| Original approved baseline and later revised baselines, kept separately                  | `construction_schedule_baselines`     |
| Planned dates and quantities for each activity in a baseline                             | `construction_schedule_entries`       |
| Progress reported by the executing party, with evidence                                  | `construction_progress_reports`       |
| Progress reviewed or verified by a different actor, kept separate from reported progress | `construction_progress_verifications` |
| Delay events, reported cause, affected activity, duration, and schedule impact           | `construction_delays`                 |

The package also owns:

- The construction permission catalogue and the construction grant table.
- Row-level security and write enforcement for the construction tables.
- The construction reference helper used to keep cross-row references inside one tenant and one node.
- A small application surface for recording and verifying progress, with no HTTP route.
- Prisma models that mirror migration `0013_construction.sql`.
- Isolation-harness cases for the construction tables and rules.
- `CREATE OR REPLACE` updates to the reporting and AI source checks so those accepted packages can cite construction rows instead of refusing the module name.
- The package record, this scope record, and the register and changelog entries.

### 2.2 Out of scope — deferred P10 stages

These are approved product scope. They are not rejected. They are not implemented by IMPL-013 Release 1.

| P10 stage | Capability                                                                                                    | Reason for deferral                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| C4        | BOQ, estimation, rate analysis, project budgets and budget revisions                                          | Requires a construction-specific commercial model and a deliberate finance boundary. It is a separate reviewable slice. |
| C5        | Construction procurement and material inventory                                                               | Reuses IMPL-008. The integration and project/site allocation rules need their own package.                              |
| C6        | Site diary, daily reports, site instructions, RFIs, offline capture, workforce and equipment field operations | Field operations are a distinct control surface and depend on the site-diary and offline rules in P10 §§12–14.          |
| C7        | Quality, ITPs, inspections, non-conformance, rework, HSE, permits, incidents, environment                     | A large control domain with its own evidence and assurance rules.                                                       |
| C8        | Contracts, obligations, subcontracts, variations, claims, retention, advance payments                         | Commercial administration needs the C4 model first and must not create a second finance engine.                         |
| C9        | Financial integration and cost control                                                                        | Reuses IMPL-007. It must follow C4 and C8.                                                                              |
| C10       | Practical completion, handover, defects, final account, closeout                                              | Depends on C7–C9 and on the completion evidence rules.                                                                  |
| C11       | Construction audit and assurance                                                                              | Reuses IMPL-010. It is not a second assurance store.                                                                    |
| C12       | Advanced integrations, BIM/CAD, GIS, telematics, AI intelligence                                              | Reuses IMPL-011 and external systems. It is not part of the project-control core.                                       |

Also out of scope for this package:

- No screen, page, route, HTTP handler, or user interface.
- No live or shared database, no production provisioning, no deployment.
- No new ledger, stock book, asset register, procurement engine, workflow engine, evidence store, reporting store, or AI store.
- No contract, variation, claim, payment certificate, budget, commitment, purchase order, goods receipt, stock movement, or asset row.
- No statutory certification, engineering judgement, safety certification, legal determination, or contractual entitlement decision.
- No external integration, BIM/CAD authoring, GIS, drone, weighbridge, barcode, CCTV, or attendance integration.
- No cross-tenant collaboration boundary. Tenant isolation remains mandatory.
- No hardcoded client, project, site, or workflow. D Sams and any hotel project are deployments, not the module.

### 2.3 Scope boundary in one sentence

Release 1 records **what the project is, how its scope and work are structured, what the approved schedule is, what progress was reported, what was verified, and what delayed it**. It does not record what the project costs, what it buys, what it stores, what it inspects, what it contracts, or what it hands over.

## 3. Dependencies

### 3.1 Hard dependencies

| Dependency                                               | Why it is required                                                                                                                                                                                           | What IMPL-013 must not do                                                                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| IMPL-003 — organisation, activation, permissions, grants | Tenant, legal entity, business, brand, branch, location, `industry_module_activations`, permission catalogue, delegated authority, `access.manage_grants`, `module_access_grants`, `cross_module_operations` | Do not create a second organisation tree, activation table, permission catalogue, or grant engine.                              |
| IMPL-004 — workforce                                     | Project manager and responsible-party references use `workforce_members` and assignments                                                                                                                     | Do not create a second worker or employment register.                                                                           |
| IMPL-005 — workflow                                      | Project authorisation cites an approved `workflow_tasks` / `workflow_decisions` row                                                                                                                          | Do not create a second approval engine or let a construction row decide a task.                                                 |
| IMPL-006 — evidence                                      | Progress and delay evidence cite `evidence_objects`                                                                                                                                                          | Do not store bytes, a second evidence row, or a checksum copy. An evidence id is a reference, not proof that bytes were stored. |
| IMPL-010 — reporting                                     | The reporting source check must accept construction records                                                                                                                                                  | Do not create a construction report table or a second reporting store.                                                          |
| IMPL-011 — AI                                            | The AI source check must accept construction records                                                                                                                                                         | Do not create a construction analysis table or contact a model provider.                                                        |

### 3.2 Dependencies that are deliberately not required for Release 1

IMPL-007 (finance) and IMPL-008 (procurement, inventory, assets) are **not** hard dependencies of this slice, because Release 1 creates no budget, commitment, purchase, stock, or asset row. The boundary is still designed for them: a later C4/C5/C9 package must call the shared engines rather than create a construction ledger or stock book.

IMPL-012 is not a dependency. The release condition is already met: IMPL-012 was accepted and closed on 2 December 2026. Construction does not depend on Hospitality screens, tables, or deployment.

### 3.3 Stage 7 entry gate

P20/P21 Stage 7 exit gate: **a second independent client can be configured without hardcoding the first client's workflows or compromising tenant isolation.**

Release 1 addresses that gate in the only way this slice can:

- Project, site, WBS, work package, and activity structures are rows, not code.
- No client name, project name, site name, workflow, or hierarchy is hardcoded.
- Every construction row is tenant-scoped and node-scoped.
- RLS is enabled and forced; `bomi_app` receives no UPDATE or DELETE privilege.
- The isolation harness must show Tenant B sees no construction rows and a member without `construction.read` sees no construction rows.

The gate is not fully closed by Release 1 alone. C4–C12 and a real second-client configuration remain later work. The package must not claim the full Stage 7 gate is closed.

### 3.4 P10 decisions that constrain this package

The following P10 architectural decisions are applied directly:

- **BOMI-P10-DEC-001** — Construction is a distinct industry module on the Universal Management Core.
- **BOMI-P10-DEC-003** — Permanent organisational structures remain distinct from temporary project structures.
- **BOMI-P10-DEC-004** — Multiple projects, sites, contractors, and work packages are supported.
- **BOMI-P10-DEC-005** — Project scope and approved scope revisions preserve history.
- **BOMI-P10-DEC-006** — WBS and activity structures are configurable by project type.
- **BOMI-P10-DEC-007** — Original and revised schedules are separately preserved.
- **BOMI-P10-DEC-008** — Reported, reviewed, and verified progress remain distinct.
- **BOMI-P10-DEC-019** — Site reporting preserves submitter, time, project, site, and evidence.
- **BOMI-P10-DEC-031** — External stakeholders receive restricted project-specific access. Release 1 does not implement external access; it must not weaken tenant isolation.
- **BOMI-P10-DEC-032** — Cross-tenant collaboration uses controlled boundaries. Release 1 does not implement it.
- **BOMI-P10-DEC-034** — Reusable configuration, not bespoke application development per client.

### 3.5 Residuals carried forward

All eight residuals recorded at IMPL-012 acceptance remain open:

1. IMPL-002 session-actor exception.
2. IMPL-006 evidence migration-role insert residual.
3. IMPL-007 database-owner posting-flag residual.
4. IMPL-008 stock-flag residual.
5. IMPL-009 movement-cause residual.
6. IMPL-010 reporting-flag residual.
7. IMPL-011 `bomi.ai_record` residual.
8. IMPL-012 `bomi.hospitality_record` trusted-owner residual.

IMPL-013 does not close, renumber, downgrade, or reclassify any of them. If implementation introduces a new trusted-owner bypass, it is recorded as a new residual; it is not presented as a permission and not hidden inside the package. The implementation review recorded R9, a platform limitation outside this trusted-owner class, in `BOMI-IMPL-013.md`. The eight residuals above remain exactly as listed.

## 4. Architecture

### 4.1 Repository surface

| Path                                                                               | Purpose                                                                                     |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `database/migrations/0013_construction.sql`                                        | Permissions, tables, functions, triggers, and the `CREATE OR REPLACE` source-check updates. |
| `database/policies/013_construction_rls.sql`                                       | Revokes, grants, RLS enable/force, and SELECT/INSERT policies. No DELETE policies.          |
| `database/prisma/schema.prisma`                                                    | Header moves through `0013_construction.sql`; models and relations mirror the migration.    |
| `apps/server/src/modules/construction/application/record-construction-progress.ts` | Records reported progress through the database function. No actor id.                       |
| `apps/server/src/modules/construction/application/verify-construction-progress.ts` | Records verification by a different actor through the database function. No actor id.       |
| `scripts/database/tenant-isolation.mjs`                                            | Migration and policy lists, expected objects, privilege checks, and construction cases.     |
| `docs/implementation/BOMI-IMPL-013.md`                                             | Package record created during implementation. This scope record remains the gate.           |
| `docs/implementation/implementation-register.md`                                   | Execution pointer and package status.                                                       |
| `CHANGELOG.md`                                                                     | Dated entry.                                                                                |

The filename and number follow the established sequence. No prior migration is edited in place. The only prior functions replaced are the two source checks named in section 4.6, because a later migration cannot add a branch to a function without replacing it.

### 4.2 Data model

The migration creates these tables. Column detail is settled during implementation; the rules below are acceptance-bearing.

| Table                                 | Purpose                                                    | Key rules                                                                                                                                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `construction_projects`               | One project at one organisational node.                    | Unique project code per tenant and node. Client is a label, not a new party register. Project manager references a workforce member at the same node. No status column that can be silently rewritten; authorisation is a separate row.         |
| `construction_project_authorisations` | Distinguishes an authorised project from a proposed one.   | Cites an approved `workflow_task` / `workflow_decision` at the same node. The deciding actor is not the project owner. The authorisation is append-only.                                                                                        |
| `construction_scope_versions`         | Controlled scope text and revisions.                       | Version number unique per project. `supersedes_id` points at an earlier version of the same project. The original and every revision remain. Update and delete refused.                                                                         |
| `construction_sites`                  | One site or work area of a project.                        | Site belongs to one project. Multiple sites per project. Same tenant and node as the project.                                                                                                                                                   |
| `construction_wbs_nodes`              | Configurable WBS element.                                  | Parent belongs to the same project. Self-parent and cycles refused. Code unique within a project.                                                                                                                                               |
| `construction_work_packages`          | Manageable unit of scope.                                  | WBS node belongs to the same project. Responsible party references a workforce member or a recorded party label at the same node. Planned dates are proposed, not a baseline.                                                                   |
| `construction_activities`             | Activity under a work package.                             | Work package belongs to the same project. Planned dates and duration. A milestone flag. Progress method is recorded before progress.                                                                                                            |
| `construction_activity_dependencies`  | Finish-to-start dependency with optional lag.              | Predecessor and successor belong to the same project. Self-dependency and cycles refused.                                                                                                                                                       |
| `construction_schedule_baselines`     | Original or revised approved baseline.                     | Version unique per project. `supersedes_id` points at an earlier baseline of the same project. Authorisation cites an approved workflow decision. The original baseline is not overwritten.                                                     |
| `construction_schedule_entries`       | One activity's planned dates and quantity in one baseline. | Baseline and activity belong to the same project and node. One entry per activity per baseline. Update and delete refused.                                                                                                                      |
| `construction_progress_reports`       | Progress reported by the executing party.                  | Activity belongs to the same project and node. Reporter is the session actor. Quantity and percentage are recorded with the method. Evidence is an optional `evidence_objects` reference at the same node. Update and delete refused.           |
| `construction_progress_verifications` | Reviewed or verified progress, separate from the report.   | Report belongs to the same project and node. Verifier is a different actor from the reporter. Outcome is accepted, accepted with observations, or rejected. The report row is not changed. Update and delete refused.                           |
| `construction_delays`                 | Delay event affecting an activity.                         | Activity belongs to the same project and node. Cause, responsible party if established, duration, schedule impact, mitigation, and optional evidence. The record does not make a contractual or legal determination. Update and delete refused. |
| `construction_permission_grants`      | Construction permission grants.                            | Written only through `access.manage_grants` at the same node. The actor cannot grant themselves. One row per actor, permission, and node.                                                                                                       |

A project is not authorised because it exists. It is authorised because an append-only authorisation row cites an approved workflow decision. A progress report is not verified because it exists. It is verified only by a separate verification row. A baseline is not current because it exists. It is current because it is the latest approved baseline for the project.

### 4.3 Permissions

New permissions:

- `construction.read`
- `construction.manage_projects`
- `construction.manage_sites`
- `construction.manage_scope`
- `construction.manage_schedule`
- `construction.record_progress`
- `construction.verify_progress`
- `construction.record_delay`

One permission does not imply another. The existing IMPL-003 placeholder `construction.manage_site_records` remains in the catalogue as the earlier name and does not grant any Release 1 operation. This mirrors the IMPL-012 treatment of `hospitality.manage_accommodation`.

The module must be active at the row's node. `construction.read` is required for every row read. The write permission is selected from the table, not from a single blanket permission. Grants are rows in `construction_permission_grants`; who may write them remains `access.manage_grants` at that same node.

### 4.4 Write enforcement and immutability

`bomi.enforce_construction_write()` is a `BEFORE INSERT OR UPDATE OR DELETE` trigger on every construction table except the grant table. It:

- Refuses UPDATE and DELETE for every role.
- Sets `tenant_id` and `owner_user_account_id` from the session, not from the request body.
- Refuses a tenant, scope, or node that does not exist.
- Refuses an inactive construction module at the node.
- Selects the required permission by table and refuses the write when the session actor does not hold it.
- Validates same-project and same-node references through `bomi.construction_reference(...)`.
- Validates project authorisation, WBS parentage and cycles, schedule entry ownership, and verifier separation in dedicated constraint triggers.

`construction_permission_grants` uses the existing grant-administration pattern: `bomi.enforce_grant_administration()`, owner and scope checks, a construction-permission check, and the organisation audit trigger.

### 4.5 Trusted helper paths and the flag question

Release 1 needs one helper path only if a row is intentionally not insertable by `bomi_app` directly. The preferred design is:

- `bomi_app` receives INSERT privilege only on rows it may record directly.
- Helper-only rows (if any) are inserted by `SECURITY DEFINER` functions owned by the schema owner, with `SET search_path = pg_catalog`.
- The trigger recognises the helper path by `current_user <> 'bomi_app'`, not by a request-role-settable flag.
- If a transaction-local marker is still required, it is role-bound exactly as the F1 Option A′ correction requires: honoured only when `current_user <> 'bomi_app'`, inert for `bomi_app`, and tested with the flag set by the request role.
- A direct `bomi_app` write takes the full check sequence with or without the marker.

This is a design position, not an implemented one. If implementation adds a marker, it becomes a new residual of the same class as the eighth and is recorded as such. If implementation avoids a marker, the marker class adds no ninth residual; any other new residual is still recorded explicitly. IMPL-013 avoided the marker and recorded R9, a temporary-trigger limitation in the existing trigger-depth guard, in `BOMI-IMPL-013.md`.

### 4.6 Reporting and AI citations

IMPL-010 and IMPL-011 already accept `construction` as a module name but refuse a citation with `that industry module is not recorded`. Migration `0013` replaces:

- `bomi.reporting_require_source(...)`, and
- `bomi.ai_require_source(...)`

with versions that add construction branches while preserving every existing branch exactly. The construction branches accept at least:

- `construction_project`
- `construction_site`
- `construction_work_package`
- `construction_activity`
- `construction_progress_report`
- `construction_progress_verification`
- `construction_delay`

A citation resolves the row's scope and node, requires the actor to hold `construction.read` at that node, and changes no construction row. A citation of a construction row at another node, or by an actor without `construction.read`, is refused. A management report or AI analysis that cites construction does not become a construction record and does not create a finance, stock, or asset row.

### 4.7 Application surface

Two server functions, both using the existing `SessionQueryClient`:

- `recordConstructionProgress` calls a `bomi.record_construction_progress(...)` function with the activity, reported date, quantity, percentage, method, evidence reference, and note.
- `verifyConstructionProgress` calls a `bomi.verify_construction_progress(...)` function with the report, outcome, verified quantity, evidence reference, and note.

Neither function sends an actor id. There is no HTTP route, controller, page, or screen. Database checks remain authoritative. The functions translate database refusals into typed reasons; they do not weaken the database checks.

### 4.8 Configuration and tenancy

- A tenant may have multiple construction projects.
- A project may have multiple sites.
- A project may have multiple work packages, activities, baselines, progress reports, and delays.
- WBS shape is project-specific; no universal building/road hierarchy is enforced.
- Nothing in the migration names a client, a project, a site, a discipline, or a workflow.
- All rows are tenant-scoped and node-scoped. Cross-tenant access is not a configuration option.

## 5. Acceptance criteria

The package is acceptable only when all of the following are demonstrated. Criteria are written so the isolation harness and the package record can show evidence for each one.

### A. Scope and architecture

1. The migration creates only the Release 1 tables listed in section 4.2, plus the required functions, triggers, indexes, and grants.
2. No table duplicates a finance ledger, stock book, asset register, procurement order, workflow decision, evidence object, report, or AI analysis.
3. `industry_module_activations` is required for construction, and an inactive module refuses the write.
4. The existing `construction.manage_site_records` permission is left intact and does not grant a Release 1 operation.
5. No screen, HTTP route, external integration, or hardcoded client configuration is added.
6. Prisma mirrors `0013_construction.sql`, and the schema header names `0013_construction.sql`.

### B. Functional and data integrity

7. A project can be recorded with a unique code, a client label, a contracting node, a type, proposed dates, and a project manager from the same node.
8. A project that exists but has no authorisation row is treated as proposed, not authorised.
9. An authorisation requires an approved workflow decision at the same node, and the deciding actor is not the project owner.
10. A scope revision is a new row; the original scope remains readable; update and delete are refused.
11. A WBS parent from another project is refused; a self-parent and a cycle are refused.
12. A work package or activity that references a WBS node, work package, or project at another node is refused.
13. A schedule baseline is immutable; a revised baseline is a new row that points at the earlier baseline; the earlier baseline remains.
14. A schedule entry for an activity outside the baseline's project is refused; a duplicate activity in one baseline is refused.
15. A progress report for an activity outside the project or node is refused; the reporter is the session actor; evidence from another node is refused.
16. A progress verification by the same actor who reported the progress is refused; a different actor may verify; the report row is unchanged.
17. A delay record for an activity outside the project or node is refused; the record does not make a legal or contractual determination.
18. Update and delete are refused on every construction row for every role.

### C. Security and tenancy

19. `bomi_app` has SELECT and INSERT only on construction rows, plus the grant-table privileges; it has no UPDATE or DELETE.
20. RLS is enabled and forced on every construction table. There is no DELETE policy.
21. A member without `construction.read` sees no construction rows.
22. Tenant B sees no construction projects, sites, work packages, activities, baselines, progress, or delays.
23. A self-grant is refused. A grant without `access.manage_grants` is refused.
24. A migration-role insert without the required permission is refused.
25. If a helper marker is used, it is role-bound, inert for `bomi_app`, and does not let a request-role session bypass node, activation, or permission checks.
26. `authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required except where a criterion explicitly cites one.

### D. Cross-module, reporting, and AI

27. A management report can cite a construction project or progress row when the actor holds `construction.read` at that node; the citation changes no construction row.
28. A management report citation by an actor without `construction.read` is refused.
29. An AI analysis can cite a construction row under the same rule; the analysis does not create or change a construction row.
30. A citation of a construction row at another tenant or node is refused.
31. The replacement of the reporting and AI source functions preserves every existing branch; the existing finance, procurement, inventory, asset, workforce, workflow, evidence, audit, reporting, food-and-beverage, and hospitality cases still pass.

### E. Verification

32. `pnpm db:validate` exits 0.
33. `pnpm typecheck` exits 0 for all workspace projects.
34. `pnpm lint` exits 0.
35. `pnpm test` exits 0, with no skipped test.
36. `pnpm test:isolation` exits 0 on PostgreSQL 16.16, including the session lifecycle and every construction case in section 5A–D.
37. No test is skipped or weakened to make a criterion pass. A failing case is corrected in the implementation, not deleted from the harness.

### F. Documentation and owner gate

38. `docs/implementation/BOMI-IMPL-013.md` records the implementation, its boundaries, and the verification results.
39. The implementation register, approval register where applicable, industry-modules status, and changelog are consistent.
40. All eight existing residuals remain open with their identifiers and descriptions; none is closed, renumbered, downgraded, or reclassified.
41. Any new residual is recorded explicitly and is not presented as a permission.
42. The package is handed back as **IMPLEMENTED. NOT ACCEPTED.** Acceptance remains the owner's separate decision.
43. No commit, push, deploy, release, live SQL, or shared-database migration is made.

## 6. Implementation controls and sequence

If the owner confirms section 1, implementation proceeds in this order:

1. **Schema and rules.** Write `0013_construction.sql` and `013_construction_rls.sql`; add the permission catalogue, tables, functions, triggers, RLS, and the two source-check replacements.
2. **Prisma mirror.** Extend `schema.prisma` through `0013`, keeping the existing style and relations.
3. **Application surface.** Add the two server functions and unit tests for their typed refusals.
4. **Isolation harness.** Add the migration and policy, expected objects, privilege checks, and the construction cases for section 5.
5. **Documentation.** Create `BOMI-IMPL-013.md`, update the register and changelog, and record the verification evidence.
6. **Verification.** Run `db:validate`, `typecheck`, `lint`, `test`, and `test:isolation` against a disposable database. If the host cannot reach PostgreSQL, use the existing container path; do not substitute a live database.
7. **Hand-back.** Report results, including anything not run, and leave acceptance to the owner.

Implementation controls:

- Do not edit accepted migrations in place. Replace the two source-check functions in `0013` and preserve their existing branches.
- Do not apply SQL to a live or shared database.
- Do not commit, push, deploy, or release.
- Do not add screens, routes, providers, buckets, or external integrations.
- Do not close any residual.
- Do not repeat the F1 defect: a request-role-settable flag must never be the only gate.
- Do not copy a source record into a report or an AI analysis. Cite it.

## 7. Risks and open decisions

1. **Scope size.** Release 1 is the project and site control core. If the owner wants C4 or C6 in the same package, the table count and review surface grow materially. The recommendation is to keep this package at C1–C3.
2. **Authorisation dependency.** Project authorisation uses IMPL-005 workflow decisions. If the workflow decision model cannot express project authorisation cleanly, implementation may add a construction authorisation row that cites the decision. It must not add a second approval engine.
3. **Flag risk.** A new helper marker could repeat the F1 class of defect. The preferred design avoids a marker or role-binds it. The implementation review must test the flag set by `bomi_app`.
4. **Source-check replacement.** Replacing `reporting_require_source` and `ai_require_source` is the highest regression risk in the package. The existing branches must be copied exactly and covered by the existing isolation cases.
5. **WBS cycles.** Cycle prevention needs a deterministic check. The implementation must test a direct self-parent, a two-node cycle, and a cross-project parent.
6. **Prisma drift.** The schema is large. The implementation must update the header and every relation, and `db:validate` must pass.
7. **Stage 7 gate.** Release 1 improves configurability and tenant isolation but does not close the full Stage 7 exit gate. The hand-back must not claim otherwise.

## 8. Next gate

**Owner confirmation of scope.** If confirmed, implementation of BOMI-IMPL-013 Release 1 begins. If the owner prefers a different slice, the scope is amended here before any migration is written.

No SQL was applied. No code, policy, or test was changed. No commit, push, deploy, or release was made. The eight residuals remain open. IMPL-013 is authorised to proceed but is **not implemented**.
