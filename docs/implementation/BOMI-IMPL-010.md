# BOMI-IMPL-010

Status: **ACCEPTED BY PROJECT OWNER**.

The owner accepted this package on 1 December 2026, on `BOMI-IMPL-010-ACCEPTANCE-REVIEW.md`, with all six residuals remaining open. Acceptance does not commit, push, or provision anything. The same instruction separately authorised IMPL-011.

Name: Reporting and operational assurance.

## Implementation record

The migration is `database/migrations/0010_reporting_assurance.sql`. Policies are `database/policies/010_reporting_assurance_rls.sql`.

This package records a management report, the records that report cites, an operational exception, a review of that exception, a review of an original evidence object, an assurance investigation, and a finding on that investigation. It does not add a screen. Stage 2 task visibility stays in IMPL-005. Hospitality and Construction are not built. AI is not built. D Sams products and departments are not in this migration.

A report is not a second ledger and not a second stock book. It stores the kind, the period, the node, and the identities of the records it cites. It does not store a balance, a score, or a copy of the source. `bomi.prepare_management_report` is the only request-role path. It requires `reporting.prepare` at the report's node. Each citation must be a row that already exists in this database, at that same node, and the session actor must hold the read permission for that record. A reporting permission does not grant finance, stock, evidence, workflow, or food authority.

The report kinds are owner and executive, departmental, sales, expense, inventory, production, workforce, exception monitoring, and performance. A sales report cites a journal or a service order. An expense report cites a journal, a payment, a budget, or a commitment. An inventory report cites a movement, a count, an item, an order, or a receipt. A production report cites a batch, a waste record, or a movement. A workforce report cites a department, an employment, or an assignment. There is no attendance record in the workforce package, so this package does not invent one. An exception report cites a task or an operational exception. A departmental report cites at least one department and may cite other records at that node. An owner report and a performance report may cite any recorded kind. None of these reports calculates a stored total.

`hospitality` and `construction` are accepted source-module names. A citation of either is refused with `that industry module is not recorded` until that module exists. The refusal is in the database. A later package can extend the source check. It does not need a second report table.

`bomi.record_operational_exception` cites one existing record and does not change it. `bomi.review_operational_exception` records a review by a different actor. The actor who recorded the exception cannot review it. The review does not change the exception or the cited record. `bomi.review_evidence` records a review of one original. It requires `reporting.review_evidence` and `evidence.read` at that original's node. It is not an annotation and it does not change the checksum, the key, or the bytes.

`bomi.open_assurance_investigation` cites one opening record. It does not decide a task, post a journal, or move stock. `bomi.record_assurance_finding` adds a citation to that investigation and does not change the investigation or the cited record. Evidence, audit, and these assurance rows stay separate records.

An audit event has no organisational node. A report may cite one when the actor holds tenant-scoped `audit.read`. The citation does not claim that the event happened at the report's node. It claims that the event exists in the tenant.

The request role has no insert privilege on reports, citations, exceptions, reviews, investigations, or findings. Update and delete are refused for every role. A database owner can set `bomi.reporting_record` and insert a row in that transaction. The flag is not a reporting permission. The trigger still requires the session actor to hold the matching reporting permission, and a citation still has to match a real record at that node. Setting the flag without that actor, or citing a missing record, does not commit. Forging the session actor remains the IMPL-002 exception.

Permissions are `reporting.read`, `reporting.prepare`, `reporting.record_exception`, `reporting.review_exception`, `reporting.review_evidence`, `reporting.open_investigation`, and `reporting.record_finding`. One permission does not imply another. Grants are rows in `reporting_permission_grants`. Who may write them remains `access.manage_grants` at that same node. The actor cannot grant themselves.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required. Approval stays in IMPL-005.

The server function `prepareManagementReport` sends no actor id. There is no HTTP route.

## Verification

The local run on 30 November 2026 passed, each with exit code 0:

- `pnpm db:validate`
- `pnpm test` — 17 suites, 64 tests
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:isolation` — PostgreSQL 16.16, including session lifecycle

No test was skipped. Host port 54329 was refused, so the Node harness ran in a container on the database network.

The isolation run kept the earlier finance, procurement, inventory, asset, and food cases. It then refused a report without `reporting.prepare`, refused a self-grant, refused a direct insert and a direct change, refused a caller invoking the source check, and refused a migration-role insert without `bomi.reporting_record`. A report cited a journal, a service order, a department, a task, a batch, a movement, an asset, and an audit event. Journal, movement, and decision counts stayed the same. A sales report could not cite a department. A missing journal and a journal at another node were refused. A hospitality source was refused because that module is not recorded. A departmental report without a department failed the deferred citation constraint. An exception against an approved task left that task approved. The recording actor could not review it. A different actor could, and the exception text stayed the same. An evidence review left the checksum unchanged. An investigation and a finding did not decide a task, post a journal, or move stock. Tenant B and a member without `reporting.read` saw no reports. `authority_limits.enforcement` stayed `not_enforced`.

## Boundaries that remain

The IMPL-002 session-actor exception remains. The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 database-owner posting-flag residual remains. The IMPL-008 stock-flag residual remains. The IMPL-009 movement-cause residual remains. This package does not close them.

A database owner who sets `bomi.reporting_record` and the session actor can insert a report whose citations match real records. The flag alone does not. The request role cannot. Disabling triggers is a superuser maintenance action. It is not an application path.

No live route, bucket, or production database was created.

## Closure

The owner accepted this package on 1 December 2026. The review that preceded acceptance stays in `BOMI-IMPL-010-ACCEPTANCE-REVIEW.md`.

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. The IMPL-007 database-owner posting-flag residual remains open.
4. The IMPL-008 stock-flag residual remains open. An order may still be smaller than its requisition. The sum of orders cannot be larger.
5. The IMPL-009 movement-cause residual remains open.
6. A database owner can set `bomi.reporting_record` and insert a report in that transaction when the session actor holds the matching reporting permission and the citation matches a real record. The flag is not a permission.

Acceptance does not commit this record. IMPL-011 is a separate package.
