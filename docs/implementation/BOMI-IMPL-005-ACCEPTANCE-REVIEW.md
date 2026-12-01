# BOMI-IMPL-005 acceptance review

Date: 30 November 2026. Status: **review only. The owner accepted the package afterwards. This review text is unchanged.**

Reviewed the working tree on `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`, including the uncommitted IMPL-005 implementation. This revision records the two owner decisions made after the first review and the implementation that follows them.

## Owner decisions

1. **Permission administration.** `access.manage_grants` is required at the exact organisational scope. The first administrator is designated by a trusted provisioning operation. Ordinary membership does not administer grants.
2. **Task visibility.** `workflow.read` is required to see task state. A caller without that permission receives one refusal. The refusal does not say whether a task exists, or what its status, submitter, or scope is. `workflow.approve` remains sufficient to record a decision, and that operation does not return task state.

The accepted IMPL-003, IMPL-004, and IMPL-006 decisions stay accepted. The grant-administration change is an authorised follow-on. It is recorded in those implementation files and in `CHANGELOG.md`. It does not reopen their domain models.

## Specification traceability

| Approved requirement | Implementation | Evidence |
| --- | --- | --- |
| One workflow engine. Escalation does not decide | `0005_workflow.sql` | Escalation set the assignee and left status `submitted` |
| Explicit decision by a different actor | Decision row plus `effect_workflow_task_change` | Status became `approved` only after the other actor's decision. Audit actor was that session |
| Self-approval blocked | Decision trigger | `42501` while the submitter held `workflow.approve` and `workflow.read` |
| Delegation does not decide or copy a grant | Delegation insert | Status stayed `submitted`. Grant count for the delegated permission stayed 0 |
| Separation of duties | `reject_conflicting_duty` | Same role and same delegate at one node were blocked (`23514`) |
| `access.manage_grants` at the exact scope | `0006_grant_administration.sql` and `006_grant_administration_rls.sql` | Membership insert and revoke blocked (`42501`). The designated administrator inserted and revoked at the granted node |
| No implied scope | `current_actor_holds_grant_administration` matches one scope | A business administrator was blocked at another business, a sibling branch, a child location, and tenant root |
| No self-administration | Subject must differ from the session actor | Self-grant of `access.manage_grants` and of `evidence.read` blocked (`42501`) |
| Bootstrap by the provisioning role | `bomi.bootstrap_grant_administrator`, not granted to `bomi_app` | `bomi_app` call blocked (`42501`). The row stores `provisioned_by` |
| `workflow.read` for task visibility | SELECT policy and one refusal in the decision trigger | The approver without `workflow.read` decided the task, saw 0 task rows, and received the same refusal for the closed id and an unknown id |
| Authority limits stay `not_enforced` | Unchanged check | An administrator's update to `enforced` was blocked (`23514`). Stored rows stayed `not_enforced` |
| P05, P07, P08 boundaries | Workforce, finance, and evidence domain rules unchanged | Department update still needs both workforce permissions. Evidence read stays mandatory. No ledger |

P06 is one engine whose escalation does not silently approve. P03 is the one shared method. P20 Stage 2 basic task visibility is the `workflow.read` SELECT policy. There is no workflow page and no workflow route.

## Permission catalogue

| Code | Where it is stored | What it authorises |
| --- | --- | --- |
| `access.manage_grants` | `access_permission_grants` only | Create, revoke, or appoint administration at one exact scope |
| `evidence.capture`, `evidence.read`, `evidence.annotate` | `evidence_permission_grants` | Unchanged evidence operations at one node |
| `audit.read` | `evidence_permission_grants` at tenant scope | Unchanged audit read |
| `workforce.read`, `workforce.manage_structure`, `workforce.manage_employment` | `workforce_permission_grants` | Unchanged workforce operations |
| `workflow.read`, `workflow.submit`, `workflow.approve`, `workflow.escalate`, `workflow.delegate` | `workflow_permission_grants` | Unchanged workflow operations |
| `shared.grant_module_access` | Catalogue only | Still the name for module-to-module access. The insert of a module grant now also requires `access.manage_grants` |

`role_permissions` and `authority_limits` reject `access.manage_grants` (`23514`). Administrative authority has one store.

## Grant-administration matrix

The actor must be an active member of the selected tenant and hold `access.manage_grants` at the scope in the last column. The session actor cannot be the subject of a permission grant. A tenant-root holder may also insert `access.manage_grants` for a different user at one node in that tenant. That appointment does not authorise any other permission at the node.

| Write | Scope that must be held | Subject rule |
| --- | --- | --- |
| Evidence permission grant | The grant's scope. `audit.read` is tenant root | Cannot grant the session actor |
| Workforce permission grant | The grant's node | Cannot grant the session actor |
| Workflow permission grant | The grant's node | Cannot grant the session actor |
| Module-access grant | The grant's node | Cannot grant the session actor |
| `access.manage_grants` | The new grant's scope, or tenant root when appointing a different user at a node | Cannot grant the session actor |
| Role | Tenant root | The role has no subject |
| Role permission | Tenant root | Cannot name `access.manage_grants` |
| Authority limit | The limit's scope | Cannot name `access.manage_grants`. `enforcement` stays `not_enforced` |
| Organisational membership | The membership's node | Membership is not a permission and is not employment |

There is no separate role-assignment table. The request role has no other insert path into these tables. Policies and `bomi.enforce_grant_administration` both apply. A direct insert by the database owner is rejected unless it is the bootstrap function writing one `access.manage_grants` row. Revocation updates the same row to `revoked`, is audited by `bomi.record_organisation_change`, and cannot be reversed on that row. A replacement insert needs the same administrative authority.

Isolation evidence on PostgreSQL 16.16:

| Case | Result |
| --- | --- |
| Active member inserts a module grant | `42501` |
| Active member revokes a module grant | `42501`, and the grant stayed `active` |
| Administrator at the business inserts and revokes an evidence grant | Revoked. A member could not insert the replacement. The administrator could |
| Revocation audit | One update event. Actor was the administrator. Payload status was `revoked` |
| Same administrator at a child location, sibling branch, or other business | `42501` |
| Same administrator creates a role or a tenant-scoped `audit.read` grant | `42501` |
| Administrator grants `access.manage_grants` or `evidence.read` to themselves | `42501` |
| Role permission or authority limit stores `access.manage_grants` | `23514` |
| `bomi_app` calls bootstrap | `42501` |
| Tenant B inserts an evidence grant or calls bootstrap | `42501` |
| Cannot-widen of an evidence grant actor | `42501` |
| Receipt and payment on one role, and on one delegate at one node | `23514` |

## Bootstrap

`bomi.bootstrap_grant_administrator(tenant, administrator, scope_type, scope_id)` is the designation operation.

| Rule | How it is enforced |
| --- | --- |
| Trusted caller | `EXECUTE` is revoked from `PUBLIC` and is not granted to `bomi_app`. The function owner is the migration role. Inside the function, `current_user = 'bomi_app'` is rejected |
| Not membership | The function does not consult a session permission. A member's `SELECT` of it was blocked |
| One tenant | The administrator must be an active member of `target_tenant`. The scope must be that tenant's root or a node in that tenant |
| Root is explicit | Tenant root is `scope_type = 'tenant'` and a null scope id |
| Auditable | The inserted row stores `provisioned_by` as `session_user`. The existing audit trigger appends the insert. The request role cannot set `provisioned_by` |
| Not a general escalation path | The function inserts only `access.manage_grants`. The database owner cannot use the bootstrap flag to insert an evidence, workforce, workflow, or module grant |
| No browser path | There is no HTTP route and no client credential |

Subsequent administrators: an administrator who already holds `access.manage_grants` at a scope may grant it to a different user at that same scope. A tenant-root administrator may appoint a different user at one named node. The appointed user then administers that node, including grants to other people, and still cannot grant themselves.

The isolation run designated the administrator through this function at tenant root and at the nodes used by the accepted evidence and workforce cases. The tenant-root row had a non-null `provisioned_by`.

## Workflow visibility

| Actor | What they receive |
| --- | --- |
| `workflow.read` at the task node | The task row, including title and status |
| No `workflow.read`, including a member with no workflow permission | `SELECT` count 0. A decision insert for a real id and an unknown id both return `workflow access is not granted` |
| `workflow.read` at another node | `SELECT` count 0 for the task |
| `workflow.approve` at the task node, without `workflow.read` | The decision insert succeeds and does not return task columns. A later decision on that id and a decision on an unknown id return the same `workflow access is not granted` refusal |
| `workflow.approve` and `workflow.read` at the task node, and the actor is the submitter | `42501`, `the submitter cannot decide the task` |
| Another tenant | Task count 0. `workflow_task_state` refused (`42501`) |
| Direct call of `workflow_task_state` or `effect_workflow_task_change` | `42501`. Both functions run only from a trigger |

A caller who holds `workflow.read` at the task node can still receive `workflow task is not open for this node` or the submitter refusal. Those sentences are available only after the read permission has already authorised visibility.

## Separation of duties and delegation

| Behaviour | Result |
| --- | --- |
| Insert asked for `approved` | Stored `submitted`, submitter was the session |
| Submitter held approve and read | Decision blocked (`42501`) |
| Escalation at the task node | Assignee set. Status stayed `submitted` |
| Escalation using a business id as a location scope | `23514` |
| Delegation | Status stayed `submitted`. No evidence, workforce, or workflow grant was copied |
| Conflicting delegation and conflicting role | Both `23514` |
| Decision by the other actor | Status `approved`. Decision audit actor was that session |
| Approve grant only at another business | `42501` |
| Authority limits | Every row `not_enforced`. Setting `enforced` blocked (`23514`) |
| Server functions | `submitWorkflowTask` and `recordWorkflowDecision` send no actor id. `42501` and `23514` become `workflow_access_not_granted` |
| Audit | Existing `record_organisation_change` path. Direct audit append blocked (`42501`) |

## Test results

Run from the repository root on 30 November 2026, after both owner decisions were implemented. Exit code 0 for the combined run.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | Passed. Prisma reported the schema valid |
| `pnpm test` | Passed. 13 suites, 54 tests, 0 skipped |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed |
| `pnpm test:isolation` | Passed on PostgreSQL 16.16, including session lifecycle |

## Remaining limitations

- The IMPL-002 session-actor exception remains. These checks read the session actor. They do not close the credential path.
- The migration role can still insert an evidence original without `evidence.capture`. The request role cannot.
- The database owner can call `bomi.bootstrap_grant_administrator`. That is the provisioning path. It is not granted to the request role.
- `department_scope`, `team_scope`, and `position_scope` remain able to return a node for an id in the selected tenant.
- Evidence registration is still metadata. No bucket was created.
- There is no workflow route and no delete policy on the workflow tables.
- A successful decision tells the caller that the decision was recorded. It does not return status, submitter, or scope. A caller who also holds `workflow.read` can read those fields through the SELECT policy.

## Repository

Branch `main`. HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`. `origin/main` is `0ccbf695475f446ef5302f502b4a086612ede802`. Local `main` is 3 commits ahead. Nothing was pushed. The worktree is dirty. Nothing was discarded, reset, or stashed.

Accepted IMPL-006 and IMPL-004 acceptance records remain in place:

- `docs/implementation/BOMI-IMPL-006.md`
- `docs/implementation/BOMI-IMPL-006-ACCEPTANCE-REVIEW.md`
- `docs/implementation/BOMI-IMPL-006-ACCEPTANCE-VERIFICATION-001.md`
- `docs/implementation/BOMI-IMPL-004.md`
- `docs/implementation/BOMI-IMPL-004-ACCEPTANCE-REVIEW.md`
- `docs/implementation/BOMI-IMPL-004-HANDOVER.md`

The follow-on sentence in `BOMI-IMPL-003.md`, `BOMI-IMPL-004.md`, and `BOMI-IMPL-006.md` points at this package. It does not withdraw those acceptances.

IMPL-005 files include `0005_workflow.sql`, `0006_grant_administration.sql`, `005_workflow_rls.sql`, `006_grant_administration_rls.sql`, `apps/server/src/modules/workflow/`, `BOMI-IMPL-005.md`, and this review. Policy files `002`, `003`, and `004` keep their accepted domain policies. Their grant insert and update policies are replaced by `006_grant_administration_rls.sql`. `app.module.ts` still registers only `HealthController`.

## Outstanding owner decisions

None. The two decisions named in this review are implemented.

## Acceptance recommendation

IMPL-005 is ready for the owner's acceptance decision.

The workflow engine, separation of duties, exact-node `access.manage_grants`, provisioning bootstrap, and `workflow.read` visibility rule match the approved package and the two decisions. The full suite passed. This review does not mark the package accepted.

Nothing in this review was committed or pushed. No live infrastructure was provisioned and no production SQL was run.

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This review, including exact-node `access.manage_grants` and `workflow.read` for task visibility |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Conditions carried forward:

1. The IMPL-002 session-actor exception stays open.
2. `workflow_task_state` and `effect_workflow_task_change` run only from a trigger.
3. The database owner can call `bomi.bootstrap_grant_administrator`. The request role cannot.
4. `authority_limits.enforcement` remains `not_enforced`.

Acceptance does not commit this record, push it, or authorise a later package by itself. The owner separately authorised IMPL-007.
