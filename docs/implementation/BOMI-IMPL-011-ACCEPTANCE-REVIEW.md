# BOMI-IMPL-011 acceptance review

Date: 1 December 2026. Status: **review only. This review does not accept the package.**

Reviewed the working tree on `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`. The implementation is uncommitted on top of that commit. This review reads the migration, the policies, the server function, the Prisma schema, the grant-administration branch, and the isolation harness. It does not treat the implementation summary as proof. It does not accept the package, authorise a commit or push, authorise deployment, or authorise IMPL-012.

## Review scope and evidence

Files read for this review:

- `docs/implementation/BOMI-IMPL-011.md`
- `database/migrations/0011_ai_intelligence.sql`
- `database/policies/011_ai_intelligence_rls.sql`
- `database/migrations/0006_grant_administration.sql`, the `ai_permission_grants` branch only
- `database/prisma/schema.prisma`, the AI models and the header that now says the schema mirrors through `0011_ai_intelligence.sql`
- `apps/server/src/modules/ai/application/record-ai-analysis.ts`
- `apps/server/src/modules/ai/application/record-ai-analysis.spec.ts`
- `apps/server/src/bootstrap/app.module.ts`
- `database/migrations/0002_organisation_hierarchy.sql`, `bomi.record_organisation_change`
- `scripts/database/tenant-isolation.mjs`, the AI block and the function, table, and role checks
- `SECURITY.md`
- The accepted package records for the six residuals named below

Commands run for this review, each with exit code 0:

- `pnpm db:validate`
- `pnpm test` — 18 suites, 65 tests, none skipped
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test:isolation` — PostgreSQL 16.16, session lifecycle passed

Host port 54329 was refused. The Node harness ran in a container on the database network. No production SQL was run. No model provider was contacted.

An earlier isolation attempt during implementation failed because the reviewing actor still held `ai.read` when a later assertion expected that actor to see no analyses. That grant is revoked before the assertion in the current harness. This review's own isolation run passed. That earlier failure is not an outstanding defect.

## Implementation findings

The migration adds eleven tables: model versions, prompt versions, evaluations, analyses, analysis sources, output reviews, configuration requests, configuration proposals, proposal reviews, proposal activations, and `ai_permission_grants`.

An analysis has separate `assumptions`, `uncertainty`, and `interpretation` columns. Each must be non-blank. The cited record is a row in `ai_analysis_sources`, not a copy of a balance or a score. A human conclusion is a row in `ai_output_reviews`. The isolation run stored three different texts and left the interpretation unchanged after review.

A configuration request stores `business_description` and an optional `evidence_object_id`. A proposal stores `extracted_information` and `proposal_text` as separate columns and points at that request, a model version, and a prompt version. Proposal kinds are organisation structure, department, position, workflow, control, KPI, and industry requirement. The proposal text remains the text that was stored after activation.

`ai_model_versions` has `provider_label` and `version_label`. It has no secret, key, or endpoint column. The isolation run checked those column names. Nothing in the migration or the server function calls a provider. The label is ordinary text, so a caller can type a secret into it. The package does not read or transmit that text.

Prisma models match those tables, including the composite foreign keys. `pnpm db:validate` reports the schema valid. There is no generated Prisma client in the workspace, and the server path does not use one. Runtime writes go through SQL.

`app.module.ts` still registers only `HealthController`. `recordAiAnalysis` is not attached to a controller. Its SQL calls `bomi.record_ai_analysis` and passes no actor id. The unit test checks that string. It does not open a database connection.

Every `INSERT` written by the AI functions targets an AI table. The permission catalogue insert is the seed of the seven AI permissions. No statement in this migration inserts or updates a department, role, grant, journal, movement, task, decision, or evidence checksum.

## Security and tenant-isolation findings

Row-level security is enabled and forced on all eleven tables. `bomi_app` receives `SELECT` on the data tables and `SELECT`, `INSERT`, and `UPDATE` on `ai_permission_grants`. There is no `INSERT` grant and no insert policy on the data tables. There is no `DELETE` grant. The isolation run refused a direct analysis insert and a direct update.

`bomi.enforce_ai_write` refuses update and delete even when `bomi.ai_record` is set. On insert it replaces tenant and owner with the session tenant and the session actor, then checks the matching AI permission at that node. A caller-supplied owner is not kept.

`bomi.ai_require_source` runs only from a trigger. A direct call is refused. It refuses `hospitality` and `construction` with `that industry module is not recorded`. For a recognised source it requires the row in the current tenant, at the analysis node, and the session actor's read permission for that module. An AI permission is not that read permission. The isolation run refused a hospitality citation. It cited one real journal and checked that the source id was that journal.

Reviews compare the session actor with the owner of the analysis or proposal. The recording actor cannot review either. The isolation run showed both refusals, then a different actor reviewed both.

Activation requires `ai.record_activation`, an actor other than the proposal owner, and at least one review whose owner is not the proposal owner. The isolation run refused activation of a proposal that had no review, then recorded activation after a review by the other actor. The activator in that run was the same actor who wrote the review. The trigger does not require the activator to be the reviewer. Any other actor who holds `ai.record_activation` can record the activation once such a review exists. The proposer is refused by the owner comparison. The harness does not call activation as the proposer. That refusal is in the trigger, not in an assertion.

The seven permissions are separate codes. Grants use `access.manage_grants` at the same node through the existing administration function. The new branch in `0006_grant_administration.sql` recognises `ai_permission_grants` and does not change the write check. Self-grant was refused. `root_may_appoint` stays false on insert, so a tenant-root administrator does not gain a business AI grant from that flag. One sentence on `BOMI-IMPL-005.md` records the follow-on and does not change that acceptance.

`ai_permission_grants` can be read by any active member of the tenant. That is the same shape as the other grant tables. It is not a read of analyses.

Audit triggers call `bomi.record_organisation_change` after insert. That function writes `bomi.current_user_account_id()` and `to_jsonb(NEW)`. Because the before-trigger has already replaced the owner, the audit actor and the stored owner both come from the session. The AI block does not query `audit_events`. The function is the one already used by the accepted packages.

Tenant B sees no analyses. After the reviewer's AI grants are revoked, that member sees no analyses. The earlier finance, stock, food, reporting, and session-lifecycle cases still pass in the same run. `authority_limits.enforcement` stays `not_enforced`. No function name contains `approv`. The existing approval-function assertion remains in the harness.

`bomi.ai_record` is set by the security-definer functions and is cleared by `asMigrationRole`. The migration role cannot insert an analysis without it. With the flag, and with the session actor still holding `ai.record_analysis`, the same role can insert an analysis and a real citation. The savepoint rolls that row back. The flag does not skip the source check or the review check. It is not an AI permission.

The server function returns one reason, `ai_access_not_granted`, for SQL states `42501`, `23514`, and `23505`. A missing source and a missing permission therefore look the same to a future caller. The database still refuses the write. There is no route that exposes this function.

## Functional correctness findings

The request-role path records an explanation that cites a journal and keeps assumptions, uncertainty, and interpretation apart. A kind named `payment` is refused. A department proposal and a workflow proposal do not change the department count, the role count, the journal count, the movement count, the decision count, or the evidence checksum `abc123`.

Those counts show that no extra department, role, journal, movement, or decision appeared. They do not by themselves prove that an existing journal row was not updated. The migration's statements do. None of them update those tables.

The package does not limit a proposal to one activation row. A second activation would be another advice row. It would not create the proposed department. The harness records one activation.

`evidence_object_id` has no foreign key. The insert trigger checks that the original exists at the request's node and that the actor holds `evidence.read`. Evidence deletion remains refused by the evidence package.

An analysis must cite at least one source. The recording function refuses an empty list before insert, and a deferred constraint refuses an analysis that reaches commit without a source. The harness does not call the empty-list case. The owner-flag case inserts a source and then forces the constraint.

A model or prompt at another node is refused by the analysis trigger. The harness uses one business throughout and does not add that negative case.

## Test verification and coverage

This review ran the five commands above. All exited 0. Jest reported 18 suites and 65 tests, all passed, none skipped. Isolation reported PostgreSQL 16.16, session lifecycle passed, and tenant isolation passed. The host port limitation is real: port 54329 was refused on this run.

The database behaviour is in the isolation harness, not in the Jest spec. The Jest spec would pass if the function sent the right SQL string to a stub.

The isolation block covers the ungranted analysis, self-grant, separate analysis texts, a real journal citation, an unknown kind, a hospitality source, separate request and proposal text, self-review of both an analysis and a proposal, review by a different actor, activation before and after that review, unchanged operational counts and checksum, direct insert, direct update, direct source check, the owner flag, Tenant B, and a member without `ai.read`.

It does not cover an AI audit-row assertion, the proposer calling activation, a real record at another node, an empty source list, a model registered at another node, or a count of permission grants. Those rules are in the migration. They are not each asserted.

## Residual risks

The six existing residuals remain open. This review does not close them and does not rewrite their accepted records.

| # | Residual | Classification |
| --- | --- | --- |
| 1 | IMPL-002 session-actor exception | Inherited security exception. A credential that can assume `bomi_app` can set the session actor. AI owner, review, and activation follow that actor. |
| 2 | IMPL-006 evidence migration-role insert | Inherited security exception. Unchanged. |
| 3 | IMPL-007 finance posting flag | Trusted database-owner boundary. Unchanged. |
| 4 | IMPL-008 stock flag | Trusted database-owner boundary. Unchanged. |
| 5 | IMPL-009 movement-cause boundary | Trusted database-owner boundary. Unchanged. |
| 6 | IMPL-010 reporting flag | Trusted database-owner boundary. Unchanged. |
| 7 | IMPL-011 `bomi.ai_record` | New trusted database-owner boundary. The flag is not an AI permission. With the session actor and a real source, or a real review, the database owner can insert the corresponding AI row in that transaction. The request role cannot. |

The requisition rule is unchanged: an order may be smaller than its requisition, and the sum of order quantities cannot exceed it.

No residual in this table is closed by this review.

## Repository position

- Branch: `main`
- HEAD: `1555b6666cb272ddd830161b5da85fd61b8c9371`
- `origin/main`: three commits behind this HEAD (`0` behind, `3` ahead)
- Working tree: dirty and not staged
- Push: none
- Deployment: none

IMPL-011 files are untracked, including `database/migrations/0011_ai_intelligence.sql`, `database/policies/011_ai_intelligence_rls.sql`, `apps/server/src/modules/ai/`, and `docs/implementation/BOMI-IMPL-011.md`. The grant-administration change is in the untracked migration `0006_grant_administration.sql`. The isolation harness is modified and unstaged. Accepted packages through IMPL-010 are also still uncommitted on this same tree.

`zFunctional Specification and Future Engineering Instructions.txt` is untracked. It was not used as authority for this review.

An acceptance decision, if the owner makes one, applies to this working tree and this HEAD. It is not acceptance of a new commit.

## Scope exclusions

This package does not deliver Hospitality, Construction, attendance, a live AI route, a model provider, a bucket, or a production database. It does not enforce authority limits. It does not apply a configuration proposal to departments, roles, workflows, or grants. It does not decide a task, post a journal, move stock, or change original evidence.

## Acceptance recommendation

**Ready for owner acceptance with specified residual risks**

The migration enforces the boundary this package claimed. Analyses cite existing records and keep assumptions, uncertainty, interpretation, and human review apart. Proposals stay proposals. The recording actor cannot review their own analysis or proposal. Activation follows a review by someone else and does not create operational rows. The request role cannot insert those rows directly. `bomi.ai_record` stays a database-owner flag. The session-actor exception remains the inherited limit on actor attribution.

The six residuals above remain open. IMPL-011 adds a seventh of the same database-owner class. The test gaps in this review are qualifications of the evidence. They are not a second implementation of those controls.

This review does not accept the package. The owner can accept it with these residuals still open, or withhold acceptance and name the remediation required.

Nothing in this review was committed or pushed. IMPL-012 is not started.

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 1 December 2026 |
| Basis | This review, with all seven residuals remaining open |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

The recommendation above is the review as it was written. The owner decision recorded here is acceptance. The seven residuals in the residual-risks table remain open. Acceptance applies to the reviewed implementation and this working tree. It does not commit this record, push it, or deploy it. IMPL-012 is not authorised.
