# BOMI-IMPL-012 — F1 remediation self-review

Date: 2026-12-02
Scope: five-file technical self-review of the authorised F1 Option A′ remediation.
Package status: **ACCEPTED AND CLOSED BY PROJECT OWNER.**
F1 status: accepted and closed with the package on 2 December 2026.

## 1. Executive assessment

The current Option A′ implementation is technically sound for the authorised boundary,
after the test and evidence corrections recorded below. The trigger change itself is
small and consistent: the trusted flag is honoured only when the effective role is not
`bomi_app`, and the four flag paths all use that one value. The helpers retain their
intended owner execution context. No confirmed SQL security defect remains in the
authorised scope.

The self-review did find and correct five assurance defects:

1. The adversarial tests were initially masked by a sibling owner trigger on the
   pre-remediation baseline: the flagged inserts omitted `owner_user_account_id`, so
   the old early return skipped the assignment and the sibling trigger failed the row
   for the wrong reason. The tests now supply an explicit owner; the mutation check
   then fails with `Expected refusal` because the vulnerable insert succeeds.
2. There was no regression guard against future grants or role memberships widening the
   `current_user <> 'bomi_app'` trust. A catalog guard now checks the request-facing
   roles and their direct grants.
3. The cross-tenant refusal case did not pin a SQLSTATE, so a missing-table or syntax
   error could have counted as a pass. It now pins `42501`.
4. The unflagged controls did not explicitly clear the GUC first. They now clear it and
   assert it is not `'open'`.
5. The unexpected-value case was missing. An `'OPEN'` value is now tested and refused.

Two documentation inaccuracies were also corrected: the remediation record
overgeneralised the direct-`bomi_app` fall-through for the settlement table, and its
test counts were stale.

The remaining items are risks/assumptions, not known F1 implementation blockers: the
condition deliberately trusts every role other than `bomi_app`, so future privilege
grants must not give a request-facing role direct table writes; the production owner
role is not exercised in the test environment; and the settlement branch cannot be
reached by `bomi_app` today because it has no INSERT grant and the table has no INSERT
policy. These are recorded in section 11.

Recommendation: **READY FOR INDEPENDENT REVIEW** (section 12).

## 2. Files reviewed

| File                                                  | Purpose                                                                | Findings                                                                                                                                                                                                                               | Modified in this self-review?                                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `database/migrations/0012_hospitality.sql`            | Defines the hospitality trigger, helpers, grants and trigger bindings. | The role-bound `trusted_record` is applied to all four flag paths; the settlement/outage gates are boolean-safe; helper owners and `SECURITY DEFINER` declarations are correct; no SQL change required.                                | No. The prior F1 change remains as reviewed.                                                                                                 |
| `scripts/database/tenant-isolation.mjs`               | Executable PostgreSQL isolation/regression harness.                    | Tests exercised the real request role but initially missed the owner column, did not guard future grants, did not pin the cross-tenant SQLSTATE, did not explicitly clear the flag for controls, and did not test an unexpected value. | Yes: added boundary guard, explicit flag clear, explicit owner on adversarial inserts, unexpected-value case, and cross-tenant SQLSTATE pin. |
| `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` | F1 evidence record.                                                    | Direct-path wording was too broad for settlements; test counts were stale; the self-review record was not linked.                                                                                                                      | Yes: corrected wording, counts, additional guards and the self-review link.                                                                  |
| `database/roles/002_bomi_login.sql`                   | Request connection role definition.                                    | `bomi_login` is NOLOGIN/NOSUPERUSER/NOINHERIT/NOBYPASSRLS and is granted `bomi_app`; no unintended owner route. The deployment decision to issue LOGIN remains an operations action.                                                   | No.                                                                                                                                          |
| `database/migrations/0006_grant_administration.sql`   | Earlier role-bound flag precedent.                                     | Uses the same `CURRENT_USER <> 'bomi_app'` pattern for `bomi.grant_bootstrap`; its bootstrap function refuses `bomi_app`. Consistent precedent, no change needed.                                                                      | No.                                                                                                                                          |

New deliverable: `docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md` (this report).

## 3. Findings register

| ID    | File                                                  | Finding                                                                                                                                                                                                                                                                                                          | Severity                     | Confirmed?                             | Action taken                                                                                                                                                                                                                                       | Current status                      |
| ----- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| SR-01 | `scripts/database/tenant-isolation.mjs`               | Flagged adversarial inserts omitted `owner_user_account_id`. On the pre-remediation trigger the early return skipped owner assignment, so the sibling owner trigger refused the row with `owner is not an active member of the tenant`; the test failed for the wrong reason and did not demonstrate the bypass. | Medium (test assurance)      | Yes                                    | Supply an explicit owner on the four flagged adversarial inserts, direct outage and same-node inserts. The fixed trigger overwrites it; the old trigger can complete the bypass.                                                                   | Fixed and verified by mutation run. |
| SR-02 | `scripts/database/tenant-isolation.mjs`               | No regression guard against future grants/memberships widening `current_user <> 'bomi_app'`. A future direct grant to `bomi_login` would create a trusted path.                                                                                                                                                  | Medium (future risk)         | Yes, as a missing guard                | Added `assertRequestRoleBoundary`: checks no `bomi_login` write grants or direct helper execute, no PUBLIC grant, `bomi_app` has no memberships, `bomi_login` only has `bomi_app`, and both roles lack superuser/`BYPASSRLS`/inherit/`CREATEROLE`. | Fixed and passing.                  |
| SR-03 | `scripts/database/tenant-isolation.mjs`               | Cross-tenant refusal assertion accepted any error.                                                                                                                                                                                                                                                               | Low                          | Yes                                    | Pinned SQLSTATE `42501`.                                                                                                                                                                                                                           | Fixed and passing.                  |
| SR-04 | `scripts/database/tenant-isolation.mjs`               | Unflagged controls relied on earlier cleanup for the flag state.                                                                                                                                                                                                                                                 | Low                          | Yes                                    | Explicitly clear `bomi.hospitality_record` and assert it is not `'open'` before controls.                                                                                                                                                          | Fixed and passing.                  |
| SR-05 | `scripts/database/tenant-isolation.mjs`               | No unexpected/empty-value case.                                                                                                                                                                                                                                                                                  | Low                          | Yes                                    | Added an `'OPEN'` case; exact `'open'` comparison is required. Empty and NULL are covered by controls and the fresh-owner case.                                                                                                                    | Fixed and passing.                  |
| SR-06 | `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` | “Direct `bomi_app` write … full checks” was too broad for settlements, which raise at the settlement gate before the common checks.                                                                                                                                                                              | Low (documentation accuracy) | Yes                                    | Corrected the wording.                                                                                                                                                                                                                             | Fixed.                              |
| SR-07 | `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` | Test counts were stale after the added guard/case.                                                                                                                                                                                                                                                               | Low                          | Yes                                    | Updated to 70 passed / 136 expected-refusal lines and listed the new guards.                                                                                                                                                                       | Fixed.                              |
| SR-08 | `database/migrations/0012_hospitality.sql`            | The condition trusts every effective role other than `bomi_app`; a future direct grant to `bomi_login` or another request role would broaden the bypass.                                                                                                                                                         | Medium (residual risk)       | Observation, not currently exploitable | Kept the owner-authorised condition; added the catalog guard and documented the deployment constraint.                                                                                                                                             | Open risk, guarded.                 |
| SR-09 | test environment / deployment                         | The test owner is the `postgres` superuser. A production owner role is not exercised.                                                                                                                                                                                                                            | Medium (assumption)          | Observation                            | Verified the request boundary with an authenticated non-superuser `bomi_login`; documented that request traffic must stay off the owner role.                                                                                                      | Open assumption.                    |
| SR-10 | `database/migrations/0012_hospitality.sql`            | The settlement branch is not behaviourally reachable by `bomi_app` today because it has no INSERT grant and the table has no INSERT policy.                                                                                                                                                                      | Low (coverage gap)           | Observation                            | The gate is exercised by the fresh-owner/unset-flag case and verified by code inspection; direct settlement remains refused by privilege.                                                                                                          | Covered, not directly reachable.    |
| SR-11 | baseline mutation check                               | The harness stops at the first failed flagged case, so the baseline run demonstrates the first path rather than all four.                                                                                                                                                                                        | Low (evidence scope)         | Observation                            | Recorded the fail-fast limitation; the fixed run covers all four paths.                                                                                                                                                                            | Accepted.                           |

No confirmed SQL defect was found in the four trigger branches. The previously fixed
`NULL`/three-valued-logic issue is present in the current code (`COALESCE`) and is
covered by the fresh-owner case.

## 4. Trusted-role boundary

The actual execution model in the verification database is:

| Item                                 | Verified state                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `bomi.enforce_hospitality_write()`   | Owner `postgres`; `SECURITY INVOKER`; `SET search_path = pg_catalog`; all object references schema-qualified.                                |
| `bomi.record_hospitality_outage()`   | Owner `postgres`; `SECURITY DEFINER`; `SET search_path = pg_catalog`.                                                                        |
| `bomi.release_hospitality_outage()`  | Owner `postgres`; `SECURITY DEFINER`; `SET search_path = pg_catalog`.                                                                        |
| `bomi.settle_hospitality_stay()`     | Owner `postgres`; `SECURITY DEFINER`; `SET search_path = pg_catalog`.                                                                        |
| All `bomi.*` functions               | Owned by `postgres`; none owned by `bomi_app`.                                                                                               |
| `bomi_app`                           | NOLOGIN, NOSUPERUSER, NOINHERIT, NOBYPASSRLS; no schema `CREATE`; no memberships.                                                            |
| `bomi_login`                         | NOLOGIN by default, NOSUPERUSER, NOINHERIT, NOBYPASSRLS; only membership is `bomi_app`; no direct table writes or helper EXECUTE.            |
| Table grants on the four flag tables | Only `bomi_app` and owner `postgres`. `bomi_app`: SELECT/INSERT on room blocks, block releases and maintenance; SELECT only on settlements.  |
| Helper grants                        | `bomi_app` EXECUTE; `bomi_login` false; PUBLIC revoked.                                                                                      |
| Authenticated non-superuser login    | `current_user = bomi_login`, `session_user = bomi_login`; after `SET ROLE bomi_app`, `current_user = bomi_app`, `session_user = bomi_login`. |
| Role assumption from that login      | `SET ROLE postgres` refused `42501`; `SET SESSION AUTHORIZATION postgres` refused `42501`.                                                   |

Inside a `SECURITY DEFINER` helper, PostgreSQL sets `current_user` to the function
owner for the duration of the call. The trigger is invoker, so it sees the helper's
owner and honours the flag. A direct `bomi_app` insert runs the trigger as `bomi_app`
and cannot honour the flag. `bomi_login` cannot assume the owner role, cannot execute
the helpers directly, and has no direct write grants.

The boundary is therefore sufficiently narrow **for the current privilege state**. It
is deliberately a role-exclusion check, not an allow-list of one owner role. Future
grants are the main way it could widen; SR-02 adds a catalog guard, but the guard is a
regression alarm, not a privilege restriction. The production owner role remains an
assumption (SR-09).

The `0006` precedent supports the same pattern: `bomi.enforce_grant_administration()`
uses `CURRENT_USER <> 'bomi_app'` for `bomi.grant_bootstrap` (0006:173–181), and
`bomi.bootstrap_grant_administrator()` refuses `CURRENT_USER = 'bomi_app'`
(0006:202–204). No change was made to that migration.

## 5. Trigger analysis

The trigger computes:

```sql
trusted_record := current_user <> 'bomi_app'
  AND COALESCE(pg_catalog.current_setting('bomi.hospitality_record', true), '') = 'open';
```

The four flag paths behave as follows:

| Path                           | `bomi_app`, flag `'open'`                                                                                                                                            | `bomi_app`, flag unset/empty/other                         | Trusted helper (`current_user` = owner)                                                                                                                                  | Unexpected value                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `hospitality_room_blocks`      | `refuse_room_double_booking` runs; `trusted_record` false; full role, tenant, scope, module, permission, node and reference checks run; cross-node rows are refused. | Same as flagged; the controls prove refusal.               | Double-booking check runs; `trusted_record` true; early return. The helper has already checked room scope, membership, module and permission.                            | `'OPEN'`, `''`, whitespace and `NULL` are not `'open'`; no bypass. |
| `hospitality_maintenance`      | `'requested'`: kind gate passes; early return is skipped; full checks run. Non-`'requested'`: the outage-kind gate raises `42501` before any bypass.                 | Same; unflagged direct outage is refused by the kind gate. | Kind gate passes; early return. The helper has checked room/asset scope, membership, module, permission and dates.                                                       | Not trusted; a direct outage is refused by the kind gate.          |
| `hospitality_block_releases`   | Early return skipped; full role, tenant, scope, module, permission and block-reference checks run; cross-node release refused.                                       | Same; control proves refusal.                              | Early return. The helper has checked the block, membership, module, permission and reason.                                                                               | Not trusted; full checks run.                                      |
| `hospitality_stay_settlements` | Settlement gate raises `42501` before the common checks. The request role also lacks INSERT and the table has no INSERT policy.                                      | Same gate refusal.                                         | Gate passes; early return. The helper has checked departure scope, membership, module, permission, currency and journal total; the deferred match constraint still runs. | Not trusted; gate raises.                                          |

Order of validation is deliberate: DELETE/UPDATE are refused first; the flag is read
once; room blocks run the double-booking check before the trusted return; maintenance
validates its kind before the trusted return; the common role/tenant/scope/module/
permission/node checks run only after the flag branches. The maintenance outage-kind
gate is role-bound, so a flagged direct outage by `bomi_app` cannot slip through at its
own node.

`COALESCE(..., '')` removes the three-valued-logic hazard. Without it, an unset GUC
would make `trusted_record` `NULL`; `NOT trusted_record` would be `NULL`, and the
settlement/outage gates would not raise. The fresh-owner case covers this. Empty,
mixed-case and whitespace values are not equal to `'open'` and therefore are not
trusted.

No confirmed defect remains in this section.

## 6. Helper preservation

| Helper                       | Checks performed before the flag is set                                                                                                               | Writes                                                    | Result                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `record_hospitality_outage`  | Room at tenant/scope; active membership; module active; `hospitality.record_maintenance`; allowed outage kind; dates; reason; optional asset at node. | Maintenance row then room block.                          | PASS — block and maintenance recorded; trigger sees owner + flag.                                      |
| `release_hospitality_outage` | Block at tenant; active membership; module active; `hospitality.record_maintenance`; non-empty reason.                                                | Release row and `returned_to_service` maintenance.        | PASS — release recorded; trigger sees owner + flag.                                                    |
| `settle_hospitality_stay`    | Departure at tenant; active membership; module active; `hospitality.record_stay`; currency match; posted journal debit total equals quote.            | Settlement row; deferred reservation match still applies. | PASS — settlement recorded; `SET CONSTRAINTS … IMMEDIATE` succeeds; helper's deferred match is intact. |

The helper tests are behavioural: they call the real functions as `bomi_app`, inspect
the inserted rows, and roll back. No ordinary permission or RLS protection was weakened
to make them pass. The direct settlement insertion by `bomi_app` remains refused with
`42501` (`permission denied for table hospitality_stay_settlements`).

## 7. Regression-test assessment

The F1 block:

- runs as `bomi_app` after a catalog boundary guard;
- explicitly clears the flag before the unflagged controls;
- builds a second node, a room and a block, then withdraws hospitality there;
- grants the actor the needed permissions at the second node so the inactive-module
  case is refused by activation, not by an unrelated permission failure;
- uses `expectRefusal` with savepoints, so a failed assertion rolls back and an
  unexpected success is also rolled back before the assertion throws;
- runs all twelve required cases, the boundary guard, the unexpected-value case, the
  same-node success case, the three helper cases and the fresh-owner/unset-flag cases;
- rolls the whole transaction back at the end and on assertion failure;
- closes the fresh owner connection in a `finally`.

The tests exercise real PostgreSQL behaviour. The boundary guard is a catalog check of
actual grants/memberships; it is not a substitute for the behavioural cases.

### Mutation check against the pre-remediation trigger

A disposable database was built from the current SQL, then the pre-remediation trigger
body was injected with `CREATE OR REPLACE FUNCTION`. A copy of the harness with only a
prelude that applies the vulnerable function was run; the F1 assertions were unchanged.

- **First baseline run (before the owner-column correction):** failed with
  `flagged cross-node maintenance is refused: unexpected refusal message: owner is not an
active member of the tenant`. This was a false signal: the old early return skipped
  owner assignment, so the sibling owner trigger refused the row. The test was not
  proving the bypass.
- **Second baseline run (after supplying the explicit owner):** failed with
  `Expected refusal: flagged cross-node maintenance is refused`. The flagged insert
  succeeded under the vulnerable trigger, exactly the F1 bypass. This is the required
  demonstration that the regression tests detect the original implementation.
- **Current fixed implementation:** the same suite passes all cases.

The baseline harness stops at the first failed flagged case, so the mutation run
demonstrates the first path directly; the other three paths share the same
`trusted_record` condition and are covered by the fixed run. This fail-fast limitation
is recorded as SR-11.

Remaining coverage limits:

- The settlement branch cannot be reached by `bomi_app` without a temporary INSERT
  grant and an INSERT policy; the gate is covered by the fresh-owner/unset-flag case and
  by code inspection. The direct-insert refusal is covered.
- The cross-tenant case pins `42501` but does not distinguish tenant-scope failure from
  RLS failure. That is acceptable for the requirement (“remains refused”).
- The production owner role is not exercised (SR-09).

## 8. Migration and deployment assessment

`database/migrations/0012_hospitality.sql` is **untracked and uncommitted** in this
working tree; HEAD tracks migrations 0001–0011. It is not immutable history. The
in-place edit is consistent with the repository's current package lifecycle and the
isolation runner, which applies the SQL files directly.

- A fresh environment applies the current `0012` file and installs the corrected
  function.
- An already-provisioned environment needs the updated `CREATE OR REPLACE FUNCTION`
  statement applied (or the updated `0012` file redeployed); it is idempotent for the
  function object. No data migration is required.
- If `0012` is later committed or applied as immutable history, a future change must be
  a new forward migration containing the function replacement.
- The role and grant prerequisites are in `0001` (`bomi_app`), `0006` (grant
  administration), `database/roles/002_bomi_login.sql` (request login) and `0012`
  (hospitality function/table grants). The request login must remain separate from the
  owner role; issuing LOGIN and a password is an operations decision.
- Nothing was applied to a live or shared database. Only disposable databases were
  used.

The deployment instruction in the remediation record was corrected to say “apply the
updated `CREATE OR REPLACE FUNCTION` statement (or redeploy the updated `0012` file)”
rather than implying the whole migration is idempotent.

## 9. Changes made during self-review

| File                                                  | Change                                                                                              | Reason                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `scripts/database/tenant-isolation.mjs`               | Added `assertRequestRoleBoundary` and called it before the F1 transaction.                          | Guard against future grants/memberships widening the trusted boundary (SR-02).      |
| `scripts/database/tenant-isolation.mjs`               | Explicitly cleared and asserted the flag before the unflagged controls.                             | Make the controls independent of prior test state (SR-04).                          |
| `scripts/database/tenant-isolation.mjs`               | Added the `'OPEN'` unexpected-value refusal.                                                        | Cover unexpected values and exact matching (SR-05).                                 |
| `scripts/database/tenant-isolation.mjs`               | Added explicit `owner_user_account_id` to flagged adversarial, direct-outage and same-node inserts. | Make the tests fail against the vulnerable trigger for the intended reason (SR-01). |
| `scripts/database/tenant-isolation.mjs`               | Pinned `42501` on the cross-tenant refusal.                                                         | Prevent an unrelated SQL error from counting as a pass (SR-03).                     |
| `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` | Corrected direct-path wording, updated test counts, added the new guards and linked this review.    | Documentation accuracy (SR-06, SR-07).                                              |
| `docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md` | New self-review report.                                                                             | Required deliverable.                                                               |

No change was made to `database/migrations/0012_hospitality.sql`,
`database/roles/002_bomi_login.sql` or `database/migrations/0006_grant_administration.sql`
during this self-review. The `0012` role-bound implementation was already in place from
the prior F1 remediation. No unrelated dirty file was modified.

Before/after state:

- Before self-review: the suite was green, but the baseline mutation check failed with
  the sibling owner message, so the adversarial test was not proving the bypass; there
  was no boundary-drift guard, the cross-tenant case was unpinned, the controls relied
  on prior cleanup, and there was no unexpected-value case.
- After self-review: the boundary guard, explicit controls, unexpected-value case,
  pinned cross-tenant SQLSTATE and explicit-owner mutation behaviour are in place; the
  fixed suite is green; the vulnerable baseline fails with `Expected refusal`.

## 10. Test results

Environment: macOS, Node 22 (isolation container), Docker `postgres:16-alpine` /
PostgreSQL 16.16, disposable databases only. The isolation runner used the Node
container fallback because the host port was refused.

| Command                                    | Exit | Actual result                                                                                       |
| ------------------------------------------ | ---: | --------------------------------------------------------------------------------------------------- |
| `pnpm db:validate`                         |    0 | `The schema at prisma/schema.prisma is valid`                                                       |
| `pnpm typecheck`                           |    0 | all workspace typechecks done                                                                       |
| `pnpm lint`                                |    0 | no ESLint findings                                                                                  |
| `pnpm test`                                |    0 | 19 suites, 66 tests passed                                                                          |
| `pnpm test:isolation`                      |    0 | `tenant isolation: passed`; `session lifecycle: passed`; 70 passed / 136 expected-refusal log lines |
| Baseline mutation run (vulnerable trigger) |    1 | `Expected refusal: flagged cross-node maintenance is refused` — the bypassed insert succeeded       |

All commands above were run after the self-review changes. No result is carried over
from an earlier run. The disposable containers, databases and temporary files were
removed afterwards.

F1 case results in the fixed run: all twelve required cases PASS; the boundary guard,
unexpected-value case, helper cases, fresh-owner cases and rollback PASS. No required
case is NOT RUN.

## 11. Remaining risks and unresolved questions

1. **Role-exclusion breadth (SR-08).** `current_user <> 'bomi_app'` trusts every other
   role. A future direct grant to `bomi_login` or another request-facing role would
   widen the bypass. The new catalog guard detects the current roles' direct grants and
   memberships, but it does not prevent a new role from being granted table writes.
   Any privilege change to the hospitality tables must be reviewed against this
   condition.
2. **Production owner role (SR-09).** The test owner is the `postgres` superuser. The
   request boundary was verified with an authenticated non-superuser `bomi_login`, but
   the production deploy/owner role and its separation from request traffic are not
   exercised. Deployment must keep the owner role off request connections.
3. **Settlement branch coverage (SR-10).** `bomi_app` cannot reach the settlement
   branch today because it has no INSERT grant and the table has no INSERT policy. The
   gate is covered by the fresh-owner/unset-flag case and code inspection, not by a
   direct request-role insert.
4. **Trusted-owner capability.** The trusted owner path still skips node/activation
   checks by design. The eighth hospitality residual remains open and is not closed or
   reclassified by this review.
5. **Cross-tenant assertion layer.** The test pins `42501` but does not prove which
   barrier raised it. The requirement is refusal, and the trigger-specific cases pin
   their own messages.
6. **Baseline fail-fast (SR-11).** The mutation run stops at the first flagged case;
   the remaining paths are covered by the fixed run and the shared condition.
7. **Formatting check.** `pnpm format:check` is not one of the required gates and
   still fails on 50 files, mostly pre-existing drift. The new report and the newly
   added harness lines are Prettier-clean; the remaining drift in
   `scripts/database/tenant-isolation.mjs` is in code outside this review's edits and
   was not reformatted to avoid unrelated churn.
8. **Inherited residuals and F2/F3.** The seven inherited residuals remain open. F2
   and F3 were resolved on 2 December 2026 by the package-record correction and the
   focused-review recount; see `docs/implementation/BOMI-IMPL-012-F2-F3-RESOLUTION.md`.
   This review does not close, renumber, reclassify or accept any residual.

## 12. Final recommendation

**READY FOR INDEPENDENT REVIEW.** No known F1 implementation blocker remains in the
authorised Option A′ scope. The trigger, helper boundary, behavioural regression suite
and mutation check support the remediation. The remaining items in section 11 are
deployment assumptions, deliberate residual capability or evidence-scope limitations,
not unresolved F1 implementation defects.

This recommendation does not itself accept IMPL-012, close F1, close any residual, or
start IMPL-013. The project owner accepted and closed IMPL-012, including F1, on
2 December 2026 on the evidence in `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`; all eight
residuals remain open. IMPL-013 is authorised to proceed subject to its approved scope
and has not been started by this record.
