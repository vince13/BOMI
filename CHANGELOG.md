# Changelog

## Unreleased

### 10 December 2026 — M6 WP6-B (templates, grant delta, smoke scripts)

- Role templates + pilot segregation templates; `pnpm m6:grant-delta`, `m6:user-ready-smoke`, `m6:engineering-closeout`.

### 10 December 2026 — MVP user-ready write paths (payments, counts, match, exceptions)

- HTTP + PWA: finance payments, inventory counts, procurement invoice match, operational exception record/review.
- Gap register: `BOMI-MVP-USER-READY-GAP-REGISTER-001.md`.

### 10 December 2026 — Premium PWA UX phase 4 (onboarding, evidence, reporting)

- Onboarding layout + session subnav; sectioned workspace, `FormCard` references, list/new polish.
- Evidence, assets, intelligence, reporting KPI cards; unified `WorkspacePageIntro` (F&B/hosp/cons).
- Hospitality & construction overviews aligned with F&B quick actions.

### 10 December 2026 — Premium PWA UX phase 3 (management, mobile, core ops)

- Management layout + subnav; People/Access with `ContentSection`, `RecordPanel`, `FormCard`, grant tables.
- Shared `WorkspaceSubNav`, `StickyRecordJump` on F&B service/kitchen; mobile tap targets in tokens.
- Workflow, inventory, procurement, finance sectioned + record panels; hospitality/construction subnav aligned.

### 10 December 2026 — Premium PWA UX phase 2 (F&B)

- Food & beverage workspace: tab subnav, sectioned overview/service/kitchen/catalogue, `FbRecordPanel` for writes, `Callout` permission hints.
- Shared tables/forms: `DataTable` empty states and typography; `bomi-input` / `bomi-btn-*` tokens; `ApiForm` / `JournalForm` styling aligned with design system.

### 10 December 2026 — MVP launch Milestone 4 (register hygiene)

- Deferred register: `P10-C4` reconciled to **partially completed (tranche 1)**.
- R9: hosted posture probe (`pnpm m4:r9-hosted-posture`); **accepted residual** — not closed per IMPL-014 §6.

### 10 December 2026 — MVP launch Milestones 2 & 3 (owner-accepted)

- **Milestone 2** complete: D Sams Oven & Table production tenant, customer admin login, People/Access management UI, Playwright `test:e2e:m2-hosted`.
- **Milestone 3** complete: pilot hardening programme; acceptance docs `BOMI-MVP-MILESTONE-2-OWNER-ACCEPTANCE-001.md`, `BOMI-MVP-MILESTONE-3-OWNER-ACCEPTANCE-001.md`.
- Tracker §M1 ✅; active programme → Milestone 4. Gate F / GATE-PROD / full Gate B remain documented residuals.

### 10 December 2026 — MVP launch Milestone 3 (engineering)

- Milestone 3 pilot hardening: hosted smokes (`m3:evidence-smoke`, `m3:workflow-smoke`), backup posture probe, owner-dependencies register (M3-O-01–M3-O-10), backup/PITR ops note, stock-count and external cash/bank SOP templates, gate sign-off and MVP declaration templates.
- Tracker and `implementation-register.md`: M3 **PARTIAL** — engineering complete; programme blocked on Milestone 2 and owner sign-offs.
- `pnpm m3:engineering-closeout` bundles verification (hosted Render API, assurance tenant scope).

### BOMI-IMPL-001 — Project reconstruction and engineering foundation

- Recorded owner approval of P02, P05, and P10 on 29 November 2026.
- Recorded the infrastructure direction: Vercel, Supabase, Cloudflare R2. AWS is not a default dependency.
- Added the monorepo foundation, tenant row-level security, and the first automated checks.
- Left backend hosting, email, and the monitoring destination pending owner approval.

The P-series remains closed at P21.

### 30 November 2026

- Recorded owner acceptance of BOMI-IMPL-002 at `df4b8d789a9cda78ade696f519bfae61ed529688`, with the exceptions in `docs/implementation/BOMI-IMPL-002.md`.
- Recorded the P20/P21 implementation register. IMPL-003 is specified and not authorised for coding.
- Recorded DEC-024: design Food & Beverage, Hospitality, and Construction together, and implement them in the approved P20 order. P20 and P21 were not amended.
- Arranged the remaining packages so evidence precedes workforce, assets sit with procurement and inventory, and Construction follows Hospitality as a release order. IMPL-003 was narrowed. Coding was not authorised.
- Implemented BOMI-IMPL-003: organisation hierarchy, module activation, the permission catalogue, authority limits, and explicit cross-module grants. The package is not accepted.
- Recorded owner acceptance of BOMI-IMPL-003 on 30 November 2026, with the session-actor exception, future grant enforcement, and unenforced authority limits carried forward. IMPL-006 is the next package. The implementation remains uncommitted.
- Implemented BOMI-IMPL-006: original evidence, separate annotations, catalogue-scoped access, and append-only audit history. The package is not accepted. No storage bucket was created.
- Corrected BOMI-IMPL-006 so every original read, including a read by the registering actor, requires `evidence.read` at that node. An annotation uses the same read permission. The package remains not accepted.
- Implemented BOMI-IMPL-004: departments, teams, positions, workforce members, employment, and assignments. Employment stays distinct from organisational membership and from the login. The package is not accepted.
- Recorded the owner decision that updating an existing department requires both `workforce.read` and `workforce.manage_structure` at that node. The two permissions stay separate. The package remains not accepted.
- Recorded owner acceptance of BOMI-IMPL-006 and BOMI-IMPL-004 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. The conditions in the two acceptance reviews remain. IMPL-005 is not authorised.
- Implemented BOMI-IMPL-005: tasks, explicit decisions, escalation that does not decide a task, delegation, and separation of conflicting duties. Authority limits stay `not_enforced`. The package is not accepted.
- Recorded the owner decisions that grant administration requires `access.manage_grants` at the exact scope, with provisioning-role bootstrap, and that task-state visibility requires `workflow.read`. IMPL-005 remains not accepted. The accepted IMPL-003, IMPL-004, and IMPL-006 domain behaviour is unchanged.
- Recorded owner acceptance of BOMI-IMPL-005 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. The conditions in the acceptance review remain. The implementation is uncommitted on top of that commit.
- Implemented BOMI-IMPL-007: one shared double-entry ledger. An invoice is not a payment. A budget, a commitment, and a posted journal stay distinct. Industry modules do not receive a second ledger. The package is not accepted. No finance route was added.
- Corrected BOMI-IMPL-007 so a posted journal must balance for every database role, including the migration role. Direct finance writes by that role are refused. The package remains not accepted.
- Recorded owner acceptance of BOMI-IMPL-007 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. The IMPL-002 session-actor exception, the IMPL-006 evidence residual, and the database-owner posting-flag residual remain. The implementation is uncommitted on top of that commit.
- Implemented BOMI-IMPL-008: procurement, stock, and a shared asset register. A goods receipt records stock and does not post a journal. A count does not change stock. An asset is not a stock item. The package is not accepted. No procurement route was added.
- Recorded owner acceptance of BOMI-IMPL-008 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. The earlier residuals remain, with the database-owner stock-flag residual and the order quantity that is not capped by the requisition. The implementation is uncommitted on top of that commit.
- Implemented BOMI-IMPL-009: products, recipes, menus, production, service, dispatch, returns, and waste. Production and waste use the shared stock functions. A settlement uses the shared ledger. The package is not accepted. No food route was added. IMPL-010 is not started.
- Corrected BOMI-IMPL-009 so each stock movement records the event that created it, and so the sum of order quantities cannot exceed the requisition. The package remains not accepted.
- Recorded owner acceptance of BOMI-IMPL-009 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. The earlier residuals remain, with the database-owner movement-cause residual. The implementation is uncommitted on top of that commit.
- Implemented BOMI-IMPL-010: management reports, operational exceptions, evidence reviews, and assurance investigations. A report cites existing records and does not post a journal or move stock. The package is not accepted. No reporting route was added. IMPL-011 is not started.

### 1 December 2026

- Recorded the BOMI-IMPL-010 acceptance review. The review is ready for an owner decision. The package remains not accepted. The six residuals remain open. IMPL-011 is not started.
- Recorded owner acceptance of BOMI-IMPL-010 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. All six residuals remain open. The implementation is uncommitted on top of that commit.
- Implemented BOMI-IMPL-011: evidence-linked analyses and configuration proposals. An analysis cites existing records and does not post a journal, move stock, decide a task, or change evidence. A proposal does not create organisation rows. No provider is contacted. The package is not accepted. No AI route was added. IMPL-012 is not started.
- Recorded the BOMI-IMPL-011 acceptance review. The review is ready for an owner decision with the six inherited residuals and the new `bomi.ai_record` database-owner boundary still open. The package remains not accepted. IMPL-012 is not started.
- Recorded owner acceptance of BOMI-IMPL-011 at `1555b6666cb272ddd830161b5da85fd61b8c9371`. All seven residuals remain open, including the `bomi.ai_record` database-owner boundary. The implementation is uncommitted on top of that commit. IMPL-012 is not started.
- Implemented BOMI-IMPL-012: rooms, reservations, front desk, housekeeping, guests, and maintenance. A stay settles through the shared ledger and does not create a kitchen. The package is not accepted. No hospitality route was added. IMPL-013 is not started.
- Corrected the two defects the local run found in BOMI-IMPL-012, a trigger condition that resolved a column the shared hospitality trigger runs on and a settlement case that was refused on a unique key before the rule it named could run, and recorded the verification. Prisma validation, typecheck, lint, 66 tests, and tenant isolation on PostgreSQL 16.16 pass. The package remains not accepted. IMPL-013 is not started.

### 2 December 2026

- Resolved BOMI-IMPL-012 focused-review findings F2 and F3 without changing the F1 implementation: corrected the package record's `bomi.hospitality_record` characterisation and recorded the authoritative design-observation count as nine. The eight residuals remain open. The package remains implemented and not accepted pending the owner's decision. IMPL-013 is not started.
- Recorded owner acceptance and closure of BOMI-IMPL-012 at `d9ff3cca18b64da927fc34acd47e81522404fccb` on the evidence in `docs/implementation/BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`. F1, F2 and F3 are resolved. All eight residuals remain open. Acceptance does not authorise deployment or a live/shared migration. IMPL-013 is authorised to proceed subject to its approved scope; it is not started.
- Proposed the BOMI-IMPL-013 Release 1 scope in `docs/implementation/BOMI-IMPL-013-SCOPE.md`: the P10 C1–C3 construction project and site control core, with dependencies, architecture, acceptance criteria and explicit deferral of P10 C4–C12. Implementation has not started, no SQL or code was changed, and the eight residuals remain open. The scope awaits owner confirmation.

### 3 December 2026

- Recorded the owner confirmation of the BOMI-IMPL-013 Release 1 scope (P10 C1–C3) without amendment and the authorisation to implement.
- Implemented BOMI-IMPL-013: construction projects and authorisations, controlled scope versions, sites, WBS nodes, work packages, activities, dependencies, schedule baselines and entries, reported and verified progress, delays, construction permissions and grants, RLS, immutable write enforcement, two invoker-rights progress functions, and the Prisma mirror. Added construction branches to the reporting and AI source checks while preserving every existing branch. No screen, route, provider, ledger, stock book, asset register, workflow engine, evidence store, reporting store, or AI store was added.
- Added the construction application functions and unit tests. Extended the isolation harness with the construction migration, policy, tables, functions, privilege checks and cases. The package is **IMPLEMENTED. NOT ACCEPTED.** All eight residuals remain open; no ninth residual was introduced because no request-role-settable marker is used.
- Verified the package locally: Prisma validation, typecheck for all workspace projects, lint, 21 suites and 70 tests, and tenant isolation on PostgreSQL 16.16 with 83 passing lines and 189 expected refusals. The session lifecycle and every pre-existing module case pass. The isolation harness covers every-row immutability, cross-node construction references, a construction progress citation, a citation refused without `construction.read`, reporting and AI citations from another node, and Tenant B isolation for every construction record. No commit, push, deploy, release, live SQL, or shared-database migration was made.

### 4 December 2026

- Completed the BOMI-IMPL-013 independent security, integrity, and migration review and follow-on remediation (correcting the 3 December note that no ninth residual applied):
  - **F-01:** Narrowed `construction_permission_grants_update` in `database/policies/013_construction_rls.sql` to `bomi.grant_write_allowed(..., false)`, matching the trigger and `006_grant_administration_rls.sql`.
  - **R9 remediation:** Reproduced the temporary-trigger bypass on `bomi.construction_reference` in a disposable PostgreSQL 16 database (`visible_projects = 0` via RLS, hidden project fields disclosed via `pg_temp` trigger). Moved cross-row construction reference checks into `SECURITY DEFINER` trigger `bomi.enforce_construction_references()`, revoked `EXECUTE` from `PUBLIC` and `bomi_app` on `bomi.construction_reference`, `bomi.construction_decision`, and all construction `SECURITY DEFINER` triggers in `0013_construction.sql`, and revoked database `TEMP` privileges from `PUBLIC`, `bomi_app`, and `bomi_login` in `013_construction_rls.sql`. Retained R9 as a bounded open platform residual because inherited `0003`–`0012` helpers, `reporting_require_source`, and `ai_require_source` still rely on `pg_trigger_depth()` if `TEMP` were re-enabled or DB-owner `REVOKE TEMPORARY` were skipped on an external host.
  - **Construction integrity completion:** Enforced one authoritative verification per progress report (`UNIQUE (tenant_id, report_id)` on `construction_progress_verifications`, mapped in `verifyConstructionProgress`), enforced unique baseline approval decisions (`UNIQUE (tenant_id, authorised_decision_id)` plus project-owner, baseline-owner, and cross-table reuse checks in `bomi.enforce_construction_baseline()` and `bomi.enforce_construction_project_authorisation()`), and enforced linear scope and baseline revision chains (`UNIQUE (tenant_id, supersedes_id)` plus same-node parent checks).
  - **Verification & documentation:** Updated `database/prisma/schema.prisma`, `scripts/database/tenant-isolation.mjs`, `docs/implementation/BOMI-IMPL-013.md`, `docs/product/README.md`, `docs/architecture/system-context.md`, and the registers. All eight inherited residuals remain unchanged; R9 remains recorded. Re-verified Prisma validation, TypeScript across all five packages, ESLint, 21 Jest suites (71 tests, 0 skipped), and the fresh PostgreSQL 16.16 migration chain and isolation suite (118 `passed:` lines, 186 `blocked:` lines, `session lifecycle: passed`, `tenant isolation: passed`). Package status remains **IMPLEMENTED. NOT ACCEPTED.** No commit, push, deploy, release, live SQL, or shared-database migration was made.
- Recorded owner acceptance of **BOMI-IMPL-013 (Construction module, Release 1 — P10 C1–C3 only)** on 4 December 2026 on top of `d9ff3cca18b64da927fc34acd47e81522404fccb` (uncommitted working tree), covering the P10 C1–C3 implementation, R9 Construction-specific remediation and database `TEMP`-boundary mitigation, integrity hardening and regression tests, effective-privilege inspection, documentation reconciliation, and disposable PostgreSQL 16.16 migration and isolation results. P10 `C4–C12` remain deferred and `authority_limits.enforcement` remains `not_enforced`. All eight inherited residuals remain open unchanged; **R9** remains a **bounded open platform residual** requiring the database owner to apply the `TEMP` revocation and no subsequent `TEMP` re-grant to `PUBLIC`, `bomi_app`, or `bomi_login`. No production build, browser/E2E test, deployment, commit, push, release, live SQL, or shared-database migration was performed. All thirteen registered packages (`BOMI-IMPL-001` through `BOMI-IMPL-013` Release 1) are accepted; deferred `P10 C4–C12` (beginning with `C4`) and the non-package **D Sams Oven & Table** / staging infrastructure gates remain unstarted pending explicit owner scope confirmation and authorisation.
- Completed authorised repository baseline reconciliation, Platform Operationalisation governance preparation, next-package scope gate drafting, and canonical deferred-scope documentation (documentation and planning only; zero application code, SQL, database, cloud, or Git changes):
  - Added `docs/implementation/BOMI-REPOSITORY-RECONCILIATION-REPORT-002.md` attributing uncommitted tracked and untracked changes across `IMPL-012` and `IMPL-013` on top of `d9ff3cca18b64da927fc34acd47e81522404fccb`, documenting that `apps/server` mounts `HealthController` only and `apps/web/src/app/page.tsx` remains unmodified as application code.
  - Added `docs/implementation/BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md` preparing pending owner decisions across `ADR-001`–`004`, `ADR-007`, `ADR-009`, `ADR-011`–`013`, full `0003`–`012` **R9** closure & Supabase `TEMP`/role verification, proposed `authority_limits.enforcement` rules prior to activation, cross-environment impact of the eight inherited residuals, and the recommended priority sequence (`Platform Operationalisation → Authenticated Core HTTP APIs → F&B/Business-Control APIs and PWA → D Sams deployment readiness`, keeping `P10 C4–C12` deferred).
  - Added proposed scope gate `docs/implementation/BOMI-IMPL-014-SCOPE.md` (candidate ID `BOMI-IMPL-014` split into `WP01` R9 DB closure with 9-point local/Supabase verification and `WP02` Auth/Session + Core HTTP APIs independent of live R2, keeping live R2 lifecycle, `pgmq` workers, and `apps/web` operational PWA in provisional follow-on scope; **not registered or authorised**) and canonical `docs/implementation/deferred-scope-register.md` (with mandatory continuing package reconciliation protocol) separating deferred features (`P10 C4–C12`, unpackaged platform/PWA/R2-lifecycle/queues/monitoring/recovery/multi-client, deferred F&B/Hospitality/AI operational capabilities), retained residuals (`RES-1`–`8`, open `R9`, `authority_limits.enforcement = not_enforced`, `IMPL-002` exceptions), outstanding owner gates, and deployment gates (`Staging`, `D Sams Oven & Table`, `Production`).
  - Reconciled `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`, `docs/architecture/system-context.md`, `docs/domains/industry-modules.md`, `docs/product/README.md`, `apps/server/README.md`, `apps/web/README.md`, and `README.md`.
