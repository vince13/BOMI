# BOMI-IMPL-004

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026. The owner accepted `BOMI-IMPL-004-ACCEPTANCE-REVIEW.md` and the tree at `1555b6666cb272ddd830161b5da85fd61b8c9371`. This acceptance does not commit, push, or provision anything.

Name: Workforce, departments, and teams.

The requirements remain `BOMI-IMPL-004-HANDOVER.md`. This file records the implementation.

## Implementation record

The migration is `database/migrations/0004_workforce.sql`. Policies are `database/policies/004_workforce_rls.sql`.

Catalogue permissions added by the migration role: `workforce.read`, `workforce.manage_structure`, and `workforce.manage_employment`. Each is `shared`. A grant names one actor and one organisational node. A grant at one node does not cover another node. `workforce.manage_structure` does not grant `workforce.read`, `evidence.read`, or a cross-module operation. The request role still cannot insert, update, or delete the catalogue or a separation-of-duties rule.

`departments`, `teams`, and `positions` belong to one node. A department may name a parent in the same node. A team belongs to a department at that same node. A position carries a name and a responsibility. None of these tables stores an industry as a person's classification, and none of them approves work.

`workforce_members` names a person. The optional login link is a `user_account_id`. `employments` records status `active`, `suspended`, or `ended` for that person at one node. `assignments` places one employment at one node and at least one department, team, or position at that node. Team membership is an assignment to a team. One employment can have assignments at more than one node when each node has its own grant.

An organisational membership insert does not create an employment. An employment insert does not create a login or a `user_accounts` row. `user_accounts` remains the login.

A supporting document is an IMPL-006 original. The employment stores `evidence_object_id` and does not copy the object key or the checksum. Reading that original still requires `evidence.read`.

Every workforce insert and update calls the existing `bomi.record_organisation_change` trigger. The audit actor is the session actor. The request role still cannot update or delete `audit_events`.

The server function is `recordEmployment`. It inserts the session tenant and sends no actor id. Database errors `42501` and `23514` become `workforce_access_not_granted`. There is no HTTP route and no approval function.

## Verification

On 30 November 2026, after the IMPL-006 correction and this implementation, Prisma validation passed, `pnpm test` passed 12 suites and 51 tests, typecheck and lint passed, and `pnpm test:isolation` exited 0 on PostgreSQL 16.16, including session lifecycle.

The isolation run showed: a department insert fails without `workforce.manage_structure`; `workforce.manage_structure` alone updates zero rows; `workforce.read` alone leaves the department visible and updates zero rows; both permissions at that node store the new name; a grant at another business updates zero rows; a parent cycle is rejected; an organisational membership does not create an employment; an employment does not create a login; the employment can store an evidence id while the original stays hidden; a team at one business cannot be assigned at a location; the same person can be assigned at two businesses only after each business has `workforce.manage_employment`; the audit actor is the session while the payload names the other person; suspending membership hides workforce rows and the original, and restoring membership shows them again; a workforce assignment does not authorise a cross-module operation; Tenant B sees no Tenant A departments; catalogue writes still fail.

## Boundaries that remain

A credential that can assume `bomi_app` can still set the session actor before a trigger reads it. That is the inherited IMPL-002 exception.

A workforce permission grant requires `access.manage_grants` at the exact node. An active membership does not confer that authority, and the session actor cannot grant themselves. Revocation blocks that row. A replacement row requires the same authority. IMPL-005 records the rule.

Linking a login requires `bomi.account_is_active_member` for that tenant. A suspended membership cannot be linked.

`bomi.department_scope`, `bomi.team_scope`, and `bomi.position_scope` are security definer functions so a structure or employment change can check the parent node without `workforce.read`. A direct call can return the scope of an id in the selected tenant.

The owner decided on 30 November 2026 that `workforce.read` and `workforce.manage_structure` remain separate. Inserting a department requires `workforce.manage_structure` at that node. Updating an existing department requires both permissions at that same node: `workforce.read` makes the row visible, and `workforce.manage_structure` authorises the change. A grant at another node does not cover the department. The SELECT policy was not widened. This decision does not add a delete permission and does not change employment updates.

No bucket was created. An evidence id on an employment is a registration, not proof of stored bytes.

## Acceptance

The owner accepted this package on 30 November 2026, on `BOMI-IMPL-004-ACCEPTANCE-REVIEW.md`. The review that preceded acceptance stays in that file.

Conditions carried forward:

1. The IMPL-002 exception remains. A credential that can assume `bomi_app` can still set the session actor before a trigger reads it.
2. Who may grant `workforce.read`, `workforce.manage_structure`, or `workforce.manage_employment` was left with IMPL-005. On 30 November 2026 the owner required `access.manage_grants` at the exact node. That rule is recorded in `BOMI-IMPL-005.md`. It does not change the accepted workforce model or the department update contract.
3. Linking a login requires an active tenant membership.
4. `department_scope`, `team_scope`, and `position_scope` can return the node of an id in the selected tenant.
5. An evidence id on an employment is not proof of stored bytes.
6. Updating an existing department requires both `workforce.read` and `workforce.manage_structure` at that node. The SELECT policy does not treat the manage permission as read access.

Acceptance does not authorise IMPL-005.
