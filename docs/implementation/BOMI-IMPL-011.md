# BOMI-IMPL-011

Status: **ACCEPTED BY PROJECT OWNER**.

The owner accepted this package on 1 December 2026, on `BOMI-IMPL-011-ACCEPTANCE-REVIEW.md`, with all seven residuals remaining open. Acceptance does not commit, push, or provision anything. IMPL-012 is not started.

Name: AI management intelligence and AI-assisted configuration.

## Implementation record

The migration is `database/migrations/0011_ai_intelligence.sql`. Policies are `database/policies/011_ai_intelligence_rls.sql`.

This package records a model label, a prompt version, an evaluation note, an analysis, the records that analysis cites, a human review of that analysis, a configuration request, a configuration proposal, a human review of that proposal, and an activation of a reviewed proposal. It does not add a screen. It does not select a model vendor and it does not contact a provider. Hospitality and Construction are not built. D Sams products and departments are not in this migration.

An analysis is not a second ledger and not a second stock book. It stores the kind, the model label, the prompt version, the node, and three separate texts: assumptions, uncertainty, and the generated interpretation. The cited records stay in their own tables. A later human review is another row. It does not change the analysis.

The analysis kinds are explanation, anomaly, risk, forecast, and recommendation. Each one must cite a record that already exists at that node, and the session actor must hold the read permission for that record. An AI permission does not grant finance, stock, evidence, workflow, or organisation authority. `hospitality` and `construction` can be named as source modules. A citation of either is refused with `that industry module is not recorded` until that module exists.

A configuration request stores a business description and an optional original. A proposal stores extracted information apart from the proposal text. The proposal kinds are organisation structure, department, position, workflow, control, KPI, and industry requirement. Recording a proposal does not insert a department, a role, a workflow, a grant, a journal, a stock movement, or a task.

A review of an analysis or a proposal must be a different actor from the actor who recorded it. Activation requires that review and a different actor from the proposal's owner. The activation row records that the proposal was accepted as advice. It does not apply the proposal to the organisation.

The request role has no insert privilege on these rows. Update and delete are refused for every role. A database owner can set `bomi.ai_record` and insert a row in that transaction. The flag is not an AI permission. The trigger still requires the session actor to hold the matching AI permission, and a citation still has to match a real record at that node. Forging the session actor remains the IMPL-002 exception.

Permissions are `ai.read`, `ai.record_analysis`, `ai.review_output`, `ai.propose_configuration`, `ai.review_proposal`, `ai.record_activation`, and `ai.register_model`. One permission does not imply another. Grants are rows in `ai_permission_grants`. Who may write them remains `access.manage_grants` at that same node. The actor cannot grant themselves.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required.

The server function `recordAiAnalysis` sends no actor id. There is no HTTP route.

## Verification

The local run on 1 December 2026 passed, each with exit code 0:

- `pnpm db:validate`
- `pnpm test` — 18 suites, 65 tests
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:isolation` — PostgreSQL 16.16, including session lifecycle

No test was skipped. Host port 54329 was refused, so the Node harness ran in a container on the database network.

The isolation run kept the earlier finance, stock, food, and reporting cases. It then refused an analysis without `ai.record_analysis`, refused a self-grant, and stored a model label with no secret, key, or endpoint. An explanation cited a journal and kept assumptions, uncertainty, and interpretation in separate columns. A payment kind and a hospitality source were refused. A proposal for a department did not create a department, a role, a journal, a movement, or a decision, and it did not change the evidence checksum. The recording actor could not review the analysis or the proposal. A different actor could. Activation before that review was refused. Activation after the review left the proposal text unchanged. A direct insert, a direct change, and a direct source check were refused. A migration-role insert without `bomi.ai_record` was refused. Tenant B and a member without `ai.read` saw no analyses. `authority_limits.enforcement` stayed `not_enforced`.

## Boundaries that remain

The IMPL-002 session-actor exception remains. The IMPL-006 evidence migration-role insert residual remains. The IMPL-007 database-owner posting-flag residual remains. The IMPL-008 stock-flag residual remains. The IMPL-009 movement-cause residual remains. The IMPL-010 reporting-flag residual remains. This package does not close them.

A database owner who sets `bomi.ai_record` and the session actor can insert an analysis whose citations match real records. The flag alone does not. The request role cannot. Disabling triggers is a superuser maintenance action. It is not an application path.

No live route, bucket, provider, or production database was created. IMPL-012 is not started. This package is accepted with the seven residuals still open.
