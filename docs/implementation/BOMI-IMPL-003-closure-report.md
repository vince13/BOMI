# BOMI-IMPL-003 closure report

Date: 30 November 2026. Package status: **ACCEPTED BY PROJECT OWNER** on 30 November 2026. The review below was written before that acceptance.

## Specification comparison

The implementation matches the narrowed specification.

- A tenant holds legal entities, businesses, brands, branches, and locations.
- A business has no industry column. Activation is a separate row, and one business can hold one, two, or all three modules.
- The permission catalogue is BOMI-owned. Roles and decision limits are tenant records.
- A cross-module grant names the actor, source, target, action, and one organisational node.
- Organisational changes write an append-only audit row.
- Departments, employment, projects, workflow execution, industry screens, and approval enforcement are absent.

## The six acceptance points

| Point | Result | Evidence |
| --- | --- | --- |
| Grant enforcement | A protected cross-module operation is an insert into `cross_module_operations`. A database trigger rejects it unless the session grant matches. The application path inserts that row and does not send an actor id. | Isolation: “the protected operation is checked by the database”. Unit test: the statement is an insert and contains no actor. |
| Grant scope | The same grant does not cover a second business, a location under the granted business, or the other action. | Isolation blocked those three inserts with `42501`. |
| Actor integrity | The audit trigger writes `bomi.current_user_account_id()`. A record owned by another member still shows the session actor. The audit row cannot be rewritten. | Isolation: owner was the other member, actor was the session, rewrite blocked with `42501`. |
| Authority limits | Every limit is stored as `not_enforced`, and that value cannot be changed. No database function approves anything. | Isolation: update to `enforced` blocked with `23514`. No `bomi` function name contains “approv”. |
| Audit integrity | The payload is the inserted row. The actor is the session actor. `bomi_app` cannot update or delete `audit_events`. | Isolation audit assertion, plus the earlier blocked update and delete of audit rows. |
| Catalogue integrity | `bomi_app` cannot insert, update, or delete permissions, and cannot insert or delete a separation-of-duties conflict. | Isolation blocked each of those statements with `42501`. |

The isolation run on 30 November 2026 exited 0, including the session lifecycle. Unit tests: 41 passed. Prisma validation passed.

## Boundaries that remain

Industry tables do not exist yet. A later module package must use this same grant trigger on each protected operation. A new table that does not use it would not be checked.

The IMPL-002 residual remains. A database credential that can assume `bomi_app` can still set the session actor before the trigger reads it. The application path does not accept an actor from the request.

Authority limits are records only. IMPL-005 is where approval enforcement belongs.

No live Supabase project was created. There is no HTTP route.

## Owner acceptance

On 30 November 2026 the project owner accepted BOMI-IMPL-003. The review above stays as written.

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This closure report and the working tree reviewed the same day |
| Repository HEAD | `00ee05f8e28aba69e9b5cd19c8bdef35de3ac4eb` |
| Implementation commit | None. The accepted work is uncommitted |

Conditions carried forward:

1. The inherited IMPL-002 session-actor exception stays open. A credential that can assume `bomi_app` can still set the session actor before the trigger reads it.
2. IMPL-009, IMPL-012, and IMPL-013 must enforce the same grant on every protected cross-module operation of their own tables.
3. Approval enforcement stays in IMPL-005.
4. Stored authority limits remain `not_enforced` and are not approvals.

Acceptance does not commit the work, push it, create a Supabase project, or authorise IMPL-004. IMPL-006 is the next package.
