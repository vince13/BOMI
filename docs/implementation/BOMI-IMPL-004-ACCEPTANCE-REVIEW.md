# BOMI-IMPL-004 acceptance review

Date: 30 November 2026. Status: **review only. The owner accepted the package afterwards. This review text is unchanged.**

Reviewed the working tree on `main` at HEAD `0ccbf695475f446ef5302f502b4a086612ede802`, including the uncommitted isolation cases and `BOMI-IMPL-004.md`. The approved requirements are `BOMI-IMPL-004-HANDOVER.md`. IMPL-005 was not started.

## Approved department update contract

On 30 November 2026 the owner decided:

`workforce.read` and `workforce.manage_structure` remain separate permissions.

Updating an existing department requires both at the exact organisational node. `workforce.read` satisfies PostgreSQL row visibility. `workforce.manage_structure` authorises the structural change. Inserting a department continues to require `workforce.manage_structure` only. The SELECT policy does not treat the manage permission as read access. A grant at another node does not authorise the update. This decision does not add deletion and does not change other workforce operations.

| Case | Result required by the decision |
| --- | --- |
| `workforce.read` alone | The department stays visible and the update changes 0 rows |
| `workforce.manage_structure` alone | The update changes 0 rows |
| Both permissions at the department's node | A valid update is stored |
| Both permissions at another node | The update changes 0 rows |
| Another tenant | No department rows are visible |

## Permission matrix

The handover requires tenant isolation, exact-node scope, and catalogue permissions. The three workforce codes are catalogue entries. Each grant is one actor and one node.

| Action | Permission at the row's node | What this run observed |
| --- | --- | --- |
| Read a department, team, position, member, employment, or assignment | `workforce.read` | A structure grant alone left the department count at 0. The row became visible after `workforce.read` |
| Insert a department, team, or position | `workforce.manage_structure` | Insert failed with `42501` before the grant and succeeded after it |
| Update an existing department | `workforce.read` and `workforce.manage_structure` | Manage alone changed 0 rows. Read alone changed 0 rows. Both stored the new name. A grant at the other business changed 0 rows |
| Insert a member, employment, or assignment | `workforce.manage_employment` | Assignment at a second business failed until that node had its own grant |
| Read evidence from a workforce row | Unchanged IMPL-006 rule | The employment stored the evidence id. The original stayed hidden until `evidence.read` |
| Cross-module operation | Unchanged IMPL-003 grant | A workforce assignment did not authorise the operation (`42501`) |

`workforce.manage_structure` does not grant `workforce.read`, `evidence.read`, or a cross-module action. There is no DELETE policy. There is no function whose name grants or performs approval.

## Specification checklist

| Requirement | Result |
| --- | --- |
| Department tree at a node | Met. A child department inserts. A cycle is rejected once the row is visible |
| Team, and membership of a person in a team | Met. Team membership is an assignment to the team. A team at one business cannot be assigned at a location |
| Position and its responsibility | Met. `positions.responsibility` is required. The table has no approval column or function |
| Employment status | Met. Status is `active`, `suspended`, or `ended` |
| Assignment to an IMPL-003 node and to a department, team, or position | Met |
| A person can be employed without a login, and a login can exist without employment | Met. The member's login is null. The `user_accounts` count is unchanged by the employment |
| The same person at two nodes, without a second login | Met. Two assignments share one employment. Each node required its own `workforce.manage_employment` grant |
| Organisational membership does not create employment | Met. The employment count was unchanged after the membership insert |
| Employment does not create a login | Met |
| No industry stored as the person's classification | Met. The workforce tables have no industry column |
| History through the existing audit trigger, actor from the session | Met. The employment audit actor is the session user. The payload names the other person |
| Request role cannot update or delete that history | Met. The existing audit update and delete refusals still run in this suite |
| Supporting document is an IMPL-006 id, without a copied key or checksum | Met. `employments.evidence_object_id` is the only document reference |
| Tenant and exact-node isolation | Met. Tenant B sees no Tenant A departments. A supplied tenant id does not reveal the other tenant. A business grant does not cover a location |
| Suspending membership removes workforce visibility | Met. The same transaction sees 0 department rows while suspended and the evidence row returns after membership is restored |
| Catalogue writes still fail | Met. Insert, update, and delete of catalogue and separation-of-duties rows fail with `42501` |
| No workflow, finance, procurement, project, or industry module | Met. No such tables or routes were added |
| No approval function and no HTTP route | Met. The server still exposes only the health route. `recordEmployment` sends no actor |

## Defects found in this review

No handover requirement was unimplemented. The SELECT policy was not changed. The approved update contract matches the policies already in `004_workforce_rls.sql`.

## Test evidence

Commands run on 30 November 2026 against the reconciled working tree, after the department-update regression cases were added. No test was skipped.

| Command | Result |
| --- | --- |
| `pnpm db:validate` | Exit 0. Prisma schema valid |
| `pnpm test` | Exit 0. 12 suites, 51 tests |
| `pnpm typecheck` | Exit 0 |
| `pnpm lint` | Exit 0 |
| `pnpm test:isolation` | Exit 0. PostgreSQL 16.16. Session lifecycle passed |

`record-employment.spec.ts` checks that the insert uses the session tenant and sends no actor, and that `42501` becomes `workforce_access_not_granted`.

The isolation run shows `workforce.manage_structure` alone updating 0 rows, `workforce.read` alone updating 0 rows while the department stays visible, both permissions storing the name `Kitchen service`, a grant at the other business updating 0 rows, and Tenant B seeing no Tenant A departments.

## Residual risks

- The session-actor exception from IMPL-002 remains. Workforce triggers read the session actor and do not accept an actor argument.
- Any active member can insert a workforce permission grant. IMPL-005 owns who may grant.
- Linking a login requires an active tenant membership. A suspended membership cannot be linked.
- `department_scope`, `team_scope`, and `position_scope` can return the node of an id in the selected tenant. They are security definer so a manage grant can check a parent without `workforce.read`.
- An evidence id on an employment is a registration. It is not proof of stored bytes.

## Recommendation

**Ready for the owner's acceptance decision.**

The handover behaviour and the approved department-update contract are implemented. This review does not accept the package.

## Owner acceptance

On 30 November 2026 the project owner accepted BOMI-IMPL-004. The review above stays as written.

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This review and the handover. Updating an existing department requires both `workforce.read` and `workforce.manage_structure` at that node |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Conditions carried forward:

1. The inherited IMPL-002 session-actor exception stays open.
2. Grant administration stays in IMPL-005.
3. Linking a login requires an active tenant membership.
4. The scope helpers can return the node of an id in the selected tenant.
5. An evidence id on an employment is not proof of stored bytes.

Acceptance does not commit this record, push it, or authorise IMPL-005.
