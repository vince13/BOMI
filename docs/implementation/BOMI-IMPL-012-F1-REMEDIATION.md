# BOMI-IMPL-012 — F1 remediation (Option A′)

Status: **F1 remediation implemented and accepted with IMPL-012 on 2 December 2026.**
This document is evidence for the owner acceptance recorded in `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`. It does not close any residual.

Date: 2026-12-01
Scope: F1 only — the request role must not be able to exercise the trusted
`bomi.hospitality_record` bypass.
Authority: owner-authorised Option A′ (role-bound trusted bypass).
Baseline: `d9ff3cca18b64da927fc34acd47e81522404fccb` on `main`.

## 1. Files changed

| File | Change |
| --- | --- |
| `database/migrations/0012_hospitality.sql` | `bomi.enforce_hospitality_write()` now computes one `trusted_record` boolean and uses it at all four flag sites. The trusted bypass is honoured only when `current_user <> 'bomi_app'` and the flag is `'open'`. The maintenance outage-kind gate and settlement gate are role-bound too. |
| `scripts/database/tenant-isolation.mjs` | Added the `expectRefusal` assertion helper and the F1 regression block (isolated fixtures, second node, module withdrawal, helper preservation, direct-settlement refusal, cross-tenant refusal, migration-role checks, unset-flag checks, rollback). |
| `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` | This evidence record. |
| `docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md` | Independent self-review record, including the mutation check against the pre-remediation trigger. |

No other file was changed for F1. The working tree already contained the pre-existing IMPL-012 changes and dirty paths before this remediation; those were not modified except the two implementation files above.

Migration state: `0012_hospitality.sql` is untracked in this working tree (HEAD tracks migrations 0001–0011). It is not committed, immutable history. It has only been applied to disposable test databases. The change was therefore made in place, following the repository convention for the current package. No forward migration was authored. See section 8.

## 2. Revised trigger

The four original flag read sites are replaced by one role-bound value:

```sql
  trusted_record := current_user <> 'bomi_app'
    AND COALESCE(pg_catalog.current_setting('bomi.hospitality_record', true), '') = 'open';

  IF TG_TABLE_NAME = 'hospitality_room_blocks' THEN
    PERFORM bomi.refuse_room_double_booking(NEW.room_id, NEW.starts_on, NEW.ends_on);
    IF trusted_record THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_maintenance' THEN
    IF NEW.kind NOT IN ('requested', 'under_maintenance', 'out_of_service', 'returned_to_service') THEN
      RAISE EXCEPTION 'a maintenance kind is not recognised' USING ERRCODE = '23514';
    END IF;
    IF NEW.kind <> 'requested' AND NOT trusted_record THEN
      RAISE EXCEPTION 'a room outage is recorded through the hospitality function' USING ERRCODE = '42501';
    END IF;
    IF trusted_record THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_block_releases' AND trusted_record THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'hospitality_stay_settlements' THEN
    IF NOT trusted_record THEN
      RAISE EXCEPTION 'a stay is settled through the hospitality function' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
```

The four role-bound flag branches are therefore:

1. `hospitality_room_blocks` early return (line 514).
2. `hospitality_maintenance` outage-kind gate and early return (lines 523 and 526).
3. `hospitality_block_releases` early return (line 531).
4. `hospitality_stay_settlements` settlement gate (line 536).

A direct `bomi_app` write, with or without the flag, now falls through to the existing
`current_user <> 'bomi_app'` refusal and the full tenant, scope, module, permission,
node and reference checks for the three tables the request role may insert into. The
settlement gate refuses a direct request-role insert before those common checks. The
helpers keep their bypass because `current_user` inside a `SECURITY DEFINER` function
is the function owner.

`COALESCE(..., '')` is deliberate. On a fresh connection the custom GUC is unset and
`current_setting(..., true)` returns `NULL`; without the `COALESCE`, `NOT trusted_record`
would evaluate to `NULL` and the settlement/outage gates could be skipped. A fresh-owner
regression case below covers that path.

## 3. Trusted-helper execution boundary

Evidence was collected from disposable PostgreSQL 16.16 databases rebuilt from the
reviewed SQL files. No live or shared database was used.

| Check | Result |
| --- | --- |
| `bomi.enforce_hospitality_write()` owner / `SECURITY DEFINER` | `postgres` / `false` (invoker; it sees the caller's effective role) |
| `bomi.record_hospitality_outage()` | `postgres` / `true` |
| `bomi.release_hospitality_outage()` | `postgres` / `true` |
| `bomi.settle_hospitality_stay()` | `postgres` / `true` |
| All `bomi.*` functions | owned by `postgres`; no function owned by `bomi_app` |
| `bomi_app` attributes | `NOLOGIN`, `NOSUPERUSER`, `NOINHERIT`, `NOBYPASSRLS` |
| `bomi_login` attributes | `NOLOGIN`, `NOSUPERUSER`, `NOINHERIT`, `NOBYPASSRLS` |
| Role memberships involving the request roles | only `bomi_login` → `bomi_app` (`admin_option = false`) |
| `bomi_app` schema `CREATE` on `bomi` | `false` |
| `bomi_login` schema `CREATE` on `bomi` | `false` |
| Table grants on the four flag-guarded tables | only `bomi_app` and the owner (`postgres`); no other grantee |
| `bomi_app` table grants | `SELECT, INSERT` on `hospitality_room_blocks`, `hospitality_block_releases`, `hospitality_maintenance`; `SELECT` only on `hospitality_stay_settlements` |
| Helper `EXECUTE` | `bomi_app` = true; `bomi_login` = false; `PUBLIC` revoked |
| Authenticated non-superuser login | `current_user = bomi_login`, `session_user = bomi_login`; after `SET ROLE bomi_app`, `current_user = bomi_app`, `session_user = bomi_login` |
| `SET ROLE postgres` from that login | refused, SQLSTATE `42501`, `permission denied to set role "postgres"` |
| `SET SESSION AUTHORIZATION postgres` from that login | refused, SQLSTATE `42501`, `permission denied to set session authorization "postgres"` |

For the authenticated probe only, the disposable database temporarily gave
`bomi_login` `LOGIN` and a disposable password; it was reset to `NOLOGIN` afterwards.
The repository role definition remains `NOLOGIN`.

Conclusion: the request role cannot assume or inherit the owner role, cannot create
objects in `bomi`, and cannot execute the helper functions directly. A direct
`bomi_app` write runs the trigger as `bomi_app`; a helper write runs the trigger as
the owner. The role-bound condition therefore separates the two paths.

Limitation: the isolation harness admin connection is the PostgreSQL superuser and
can `SET ROLE` / `RESET ROLE`; that is a test-fixture capability, not a request-role
capability. The request boundary above was verified with an actual authenticated
non-superuser login in a disposable database. The production deploy/owner role is
not exercised here; the repository's `database/roles/002_bomi_login.sql` states that
request traffic must not use the migration superuser, and that issuing `LOGIN` and a
password is a later operations decision. That production-role separation remains an
assumption to verify at deployment.

## 4. Regression coverage

`scripts/database/tenant-isolation.mjs` now contains:

- `expectRefusal(client, sql, params, description, expectedText, expectedCode)`:
  runs inside a savepoint, rolls back whether the statement fails or unexpectedly
  succeeds, and pins SQLSTATE and message where the trigger is the expected barrier.
- An isolated F1 transaction, rolled back at the end (and on assertion failure), with:
  - a second business node in Tenant A;
  - a room and an unreleased block at that node;
  - hospitality activation withdrawn at that node after fixture creation;
  - same-node room/maintenance fixtures at Business A;
  - a pending departure and a prior settlement/journal for the settlement helper case.

Required cases and results:

| # | Case | Result |
| --- | --- | --- |
| 1 | `bomi_app` can set `bomi.hospitality_record` | PASS — value read back as `open`; the test then requires every flagged write to be checked |
| 2 | Flagged cross-node maintenance refused | PASS — `23514`, `the room is not at this node` |
| 3 | Flagged maintenance at an inactive-module node refused | PASS — `42501`, `hospitality is not active at this node` |
| 4 | Flagged cross-node room block refused | PASS — `23514`, `the room is not at this node` |
| 5 | Flagged cross-node block release refused | PASS — `23514`, `the room block is not at this node` |
| 6 | Valid same-node maintenance and room block still work with the flag set | PASS — rows inserted and visible |
| 7 | Approved outage/block helper still works | PASS — block and maintenance rows recorded |
| 8 | Approved block-release helper still works | PASS — release row recorded |
| 9 | Approved settlement helper still works | PASS — settlement recorded; deferred reservation match forced |
| 10 | Direct settlement insert by `bomi_app` still refused | PASS — `42501`, `permission denied for table hospitality_stay_settlements` |
| 11 | Flagged cross-tenant write refused | PASS — `42501` |
| 12 | Migration/provisioning-role behaviour intact | PASS — flagged owner insert allowed; unflagged/default owner settlement and outage refused |

Additional guards in the same block:

- A catalog guard verifies that `bomi_login` has no direct write grants on the four
  tables, cannot execute the three helpers directly, has no route to another role,
  and that both request roles lack superuser, `BYPASSRLS`, inheritance and
  `CREATEROLE`. This protects the `current_user <> 'bomi_app'` boundary from future
  grant or membership drift.
- Unflagged controls for cases 2–5, with the flag explicitly cleared first, so the
  refusals do not depend on the flag being absent.
- An unexpected flag value (`'OPEN'`) is refused, proving the comparison is exact.
- Flagged direct outage at the caller's own node refused (`42501`), covering the maintenance kind gate.
- A fresh owner connection with the flag truly unset (`NULL`, not `''`): direct settlement and direct outage are refused with the trigger messages. This covers the `COALESCE` path and prevents a `NULL` boolean from skipping a gate.
- The adversarial inserts supply `owner_user_account_id` explicitly. The fixed
  trigger overwrites it; on the pre-remediation trigger the early return skipped the
  assignment, so the sibling owner trigger masked the bypass. Supplying it makes the
  tests discriminating, as demonstrated by the mutation check in the self-review.

No required case was NOT RUN.

## 5. Commands and results

Environment: macOS (darwin), Node 22 (isolation container), Docker `postgres:16-alpine` / PostgreSQL 16.16, disposable databases only. `pnpm test:isolation` reported “Host port was refused. Running the Node harness in a separate container on the database network.” and ran the same harness in a Node container.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm db:validate` | 0 | `The schema at prisma/schema.prisma is valid` |
| `pnpm typecheck` | 0 | all workspace typechecks done |
| `pnpm lint` | 0 | no ESLint findings |
| `pnpm test` | 0 | 19 suites, 66 tests passed |
| `pnpm test:isolation` | 0 | `tenant isolation: passed`; `session lifecycle: passed`; F1 cases and controls all passed |
| Boundary-evidence script | 0 | owners, `SECURITY DEFINER`, grants, memberships, and non-superuser role-assumption refusals collected from disposable databases |

The isolation log records 70 `passed:` lines and 136 expected `blocked:` refusal lines, including all F1 cases. Disposable containers, databases and the temporary network were removed after the run.

## 6. Test matrix

All twelve required cases are PASS. The additional controls, boundary guard, unexpected-value case and fresh-owner/unset-flag checks are also PASS. The separate mutation check against the pre-remediation trigger fails as intended. There are no FAIL or NOT RUN rows for the required cases.

## 7. Assumptions and limitations

1. The production deploy/owner role is not exercised. In the test environment the owner is `postgres` (superuser). The boundary check used an authenticated non-superuser `bomi_login`, but production role provisioning must still keep request traffic off the owner role.
2. The cross-tenant case asserts refusal (`42501`); it does not pin which barrier raised (tenant scope or RLS). This matches the requirement that the flagged cross-tenant write remains refused. The trigger-specific cases pin message and SQLSTATE.
3. The trusted owner path still skips node/activation checks by design; that is the owner capability described in the IMPL-012 record. This remediation removes the request-role use of that capability, not the owner capability itself.
4. The flag remains settable by `bomi_app` but inert for `bomi_app`; the GUC was not removed or restricted.
5. `pnpm format:check` was not run. It already fails on 47 pre-existing files at HEAD and is not part of this remediation.
6. No live or shared database, production credential, commit, push or deployment was used.

## 8. Migration details (authored, not applied)

- `database/migrations/0012_hospitality.sql` is untracked and uncommitted in this working tree; HEAD tracks migrations 0001–0011. It was edited in place because it is not immutable history.
- The migration was authored and exercised only against disposable databases created by the isolation harness. It has **not** been applied to a live or shared database.
- Deployment implication: apply the updated `CREATE OR REPLACE FUNCTION` statement (or redeploy the updated `0012` file) through the normal provisioning path. The function replacement is idempotent for this object; there is no data migration. If `0012` is later committed or applied elsewhere and becomes immutable history, a future change must be a new forward migration containing the same function replacement.
- The changed function begins at line 479. The flag-handling excerpt is in section 2; the rest of the function and the migration are unchanged.

## 9. Residuals and status

- The seven inherited residuals from IMPL-002, IMPL-006, IMPL-007, IMPL-008, IMPL-009, IMPL-010 and IMPL-011 remain open. None was closed or renumbered.
- The eighth residual (`bomi.hospitality_record` as a database-owner flag) remains recorded and open. This change removes the request-role exercise of it but does not close, renumber or reclassify the residual.
- F2 and F3 were resolved on 2 December 2026 without altering this remediation: F2 by
  the dated flag-characterisation correction in the package record, F3 by the
  authoritative recount of nine observations. See
  `docs/implementation/BOMI-IMPL-012-F2-F3-RESOLUTION.md`. F1 itself is not reopened.
  `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md` remains the authoritative
  finding record, with a dated disposition footer rather than altered findings.
- F1 was accepted and closed with IMPL-012 by the project owner on 2 December 2026.
- IMPL-012 is **ACCEPTED AND CLOSED BY PROJECT OWNER**, with all eight residuals still open.
- IMPL-013 is authorised to proceed subject to its approved scope; it has not been started by this record.
- No commit, push, deploy or release change was made.

## 10. Hand-back

F1 remediation (Option A′) is implemented, the adversarial regression suite passes, and the trusted-helper boundary is evidenced. The package remains ready for independent owner review, not accepted.
