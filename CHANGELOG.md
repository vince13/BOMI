# Changelog

## Unreleased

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
