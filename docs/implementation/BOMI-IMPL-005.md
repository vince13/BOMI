# BOMI-IMPL-005

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026. The owner accepted `BOMI-IMPL-005-ACCEPTANCE-REVIEW.md`. This acceptance does not commit, push, or provision anything. The same instruction separately authorised IMPL-007.

Name: Workflow, tasks, approvals, and separation of duties.

## Implementation record

The migration is `database/migrations/0005_workflow.sql`. Policies are `database/policies/005_workflow_rls.sql`.

Catalogue permissions added by the migration role: `workflow.read`, `workflow.submit`, `workflow.approve`, `workflow.escalate`, `workflow.delegate`, and `access.manage_grants`. The workflow permissions each apply at one organisational node. One permission does not imply another. A node does not cover another node.

A task is inserted as `submitted`. The session actor is the submitter. The request role cannot update the task. Seeing the task requires `workflow.read` at that node. A caller without `workflow.read` receives one refusal, `workflow access is not granted`, for a real task id and an unknown task id. `workflow.approve` can still record a decision without `workflow.read`. That insert does not return the task status, submitter, or scope.

A decision is a separate row. The submitter cannot decide their own task. Another actor with `workflow.approve` at that same node records `approved` or `rejected`, and the task status follows that decision. A grant at another node does not decide the task. When the actor also holds `workflow.read` at the task node, a refused decision can say that the task is not open or that the submitter cannot decide it. Without `workflow.read`, those details are not returned.

An escalation names the next actor and leaves the task `submitted`. It does not approve or reject it.

A delegation names a delegate, a principal, one catalogue permission, and one node. It does not copy that permission into an evidence or workforce grant, and it does not decide a task. The same delegate cannot hold both sides of a `permission_conflicts` pair at that node. The same role cannot hold both sides either.

`authority_limits.enforcement` remains `not_enforced`. This package does not turn a stored limit into an approval.

Changes go through the existing audit trigger. The server functions `submitWorkflowTask` and `recordWorkflowDecision` send no actor id. There is no HTTP route.

## Grant administration

`access.manage_grants` is catalogue permission `11111111-1111-4111-8111-111111111121`. It is stored only in `access_permission_grants`. A role permission or an authority limit cannot store it.

The permission matches one scope. A business grant does not administer another business, a sibling branch, a child location, the tenant root, or another tenant. Tenant root is `scope_type = 'tenant'` and a null scope id. It is not inferred from a business, branch, or location.

These writes require it at the row's scope: evidence grants, workforce grants, workflow grants, module-access grants, roles, role permissions, authority limits, and organisational memberships. There is no separate role-assignment table. Roles and role permissions are tenant-root rows. The other tables use the scope stored on the row. The same check is in the row policy and in `bomi.enforce_grant_administration`. Revocation is an update to `revoked` by an administrator at that scope, and the existing audit trigger records it. A revoked row cannot be widened or reactivated. A replacement row is a new insert and requires the same authority.

An administrator cannot insert a grant whose actor is the session actor. That blocks self-assignment of `access.manage_grants` and self-assignment of evidence, workforce, workflow, and module grants. A tenant-root administrator may appoint a different user as `access.manage_grants` at one node in the same tenant. That appointment does not grant evidence, workforce, workflow, or module permissions at the node.

The first administrator is designated by `bomi.bootstrap_grant_administrator`. Execute is revoked from `PUBLIC` and is not granted to `bomi_app`. The database owner, which is the migration and provisioning role, is the trusted caller. The function inserts one `access.manage_grants` row for an active member of the named tenant, at tenant root or at one node that belongs to that tenant. The row records `provisioned_by` as the database role, and the audit trigger appends the insert. An ordinary member cannot call the function. It does not grant any other permission. Subsequent administrators are appointed by an existing administrator as described above.

This rule is the authorised follow-on for the grant paths accepted with IMPL-003, IMPL-004, and IMPL-006. Those packages stay accepted. Their domain rules are unchanged: evidence permissions stay distinct and every read requires `evidence.read`; workforce permissions stay distinct and a department update requires both `workforce.read` and `workforce.manage_structure`; workflow permissions stay distinct; organisational membership is not employment.

IMPL-007 adds `finance_permission_grants` to the same administration branch. That follow-on does not change this acceptance.

IMPL-008 adds procurement, inventory, and asset permission grants to the same administration branch. That follow-on does not change this acceptance.

IMPL-009 adds `fb_permission_grants` to the same administration branch. That follow-on does not change this acceptance.

IMPL-010 adds `reporting_permission_grants` to the same administration branch. That follow-on does not change this acceptance.

IMPL-011 adds `ai_permission_grants` to the same administration branch. That follow-on does not change this acceptance.

IMPL-012 adds `hospitality_permission_grants` to the same administration branch. That follow-on does not change this acceptance.

## Verification

The readiness run on 30 November 2026, after `access.manage_grants` and the `workflow.read` visibility rule, passed Prisma validation, `pnpm test` with 13 suites and 54 tests, typecheck, lint, and `pnpm test:isolation` on PostgreSQL 16.16, including session lifecycle. No test was skipped. Exit code 0.

The isolation run showed membership refused for grant insert and revocation, exact-node administration allowed, another business, a child location, a sibling branch, and tenant root refused from a business grant, self-grant refused, a role and an authority limit refused as stores of `access.manage_grants`, bootstrap refused for `bomi_app`, revocation audited as the administrator, a task stored as `submitted`, self-approval blocked, an approver without `workflow.read` able to decide and then receiving the same refusal for the closed task and an unknown id, escalation and delegation leaving the task `submitted`, conflicting duties blocked, Tenant B seeing no tasks, and authority limits remaining `not_enforced`.

## Boundaries that remain

The IMPL-002 session-actor exception remains.

`workflow_task_state` and `effect_workflow_task_change` run only from a trigger. A direct call is rejected. They are not a second way to read or decide a task.

No live route, bucket, or production database was created.

## Acceptance

The owner accepted this package on 30 November 2026, on `BOMI-IMPL-005-ACCEPTANCE-REVIEW.md`. The review that preceded acceptance stays in that file.

Conditions carried forward:

1. The IMPL-002 session-actor exception remains.
2. `workflow_task_state` and `effect_workflow_task_change` run only from a trigger.
3. A caller with `workflow.approve` but without `workflow.read` can record a decision and does not receive task state. A caller with `workflow.read` can still receive the specific not-open or submitter refusal.
4. The database owner can call `bomi.bootstrap_grant_administrator`. The request role cannot.
5. `authority_limits.enforcement` remains `not_enforced`.

Acceptance does not commit this record. IMPL-007 is a separate package.
