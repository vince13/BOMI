# BOMI-IMPL-012 acceptance review and closure record

Date: 2 December 2026.

Status: **ACCEPTED AND CLOSED BY PROJECT OWNER.**

This record documents the owner's acceptance and closure decision. It does not re-run tests, commit, push, deploy, approve a live or shared migration, or close any residual.

## Owner decision

The owner reviewed the implementation record, the F1 remediation evidence, the F1 self-review, the focused review, and the F2/F3 resolution report, and decided:

- BOMI-IMPL-012 is **accepted as implemented and closed** as an implementation package.
- **F1** is resolved: the Option A′ remediation is accepted on the evidence previously reviewed.
- **F2** is resolved: the flag characterisation was corrected and documented.
- **F3** is resolved: the observation count was reconciled at nine.
- The eight residuals listed below remain explicitly open and are carried forward. This acceptance does not treat them as resolved.
- **IMPL-013 — Construction** is authorised to proceed, subject to its approved scope and implementation controls.

The acceptance is not production deployment approval and is not authorisation to apply migrations to a live or shared database.

## Evidence reviewed

- `docs/implementation/BOMI-IMPL-012.md` — implementation and package record.
- `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md` — focused security and design review, including F1/F2/F3 and the eight-residual inventory.
- `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION-OPTIONS.md` — Option A′ design and invariants.
- `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md` — F1 remediation evidence and verification.
- `docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md` — self-review and mutation check against the pre-remediation trigger.
- `docs/implementation/BOMI-IMPL-012-F2-F3-RESOLUTION.md` — F2 correction and F3 recount.
- `database/migrations/0012_hospitality.sql`, `database/policies/012_hospitality_rls.sql`, `scripts/database/tenant-isolation.mjs`, and the related role and grant files.

The recorded verification for the accepted implementation is the F1 remediation run: `pnpm db:validate`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (19 suites, 66 tests), and `pnpm test:isolation` (PostgreSQL 16.16; 70 passed, 136 expected refusals), all exit 0. The mutation check against the pre-remediation trigger failed with `Expected refusal: flagged cross-node maintenance is refused`, as intended. No test suite was rerun for this record because the acceptance changes no code, SQL, policy, or test.

## Resolved findings

| Finding | Resolution                                                                                                                                                                                                                                                                                                           |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1      | Option A′ role-binds `bomi.hospitality_record` to `current_user <> 'bomi_app'`; the request role can set the GUC but cannot exercise the trusted bypass. Accepted on the F1 remediation and self-review evidence, including the mutation check.                                                                      |
| F2      | The package record's "database-owner flag" / "the flag alone does not" characterisation is corrected by a dated note. The flag remains settable by any session but is inert for `bomi_app`; the trusted path is the three `SECURITY DEFINER` helpers; the trusted-owner capability remains the open eighth residual. |
| F3      | The authoritative design-observation count is nine, not ten. The focused review's section 4 enumeration governs; no observation was deleted, merged, or reclassified.                                                                                                                                                |

## Residuals carried forward

All eight remain open, with identifiers and descriptions preserved:

| #   | Residual                                                  | Status |
| --- | --------------------------------------------------------- | ------ |
| 1   | IMPL-002 session-actor exception                          | Open   |
| 2   | IMPL-006 evidence migration-role insert residual          | Open   |
| 3   | IMPL-007 database-owner posting-flag residual             | Open   |
| 4   | IMPL-008 stock-flag residual                              | Open   |
| 5   | IMPL-009 movement-cause residual                          | Open   |
| 6   | IMPL-010 reporting-flag residual                          | Open   |
| 7   | IMPL-011 `bomi.ai_record` residual                        | Open   |
| 8   | IMPL-012 `bomi.hospitality_record` trusted-owner residual | Open   |

Acceptance does not close, renumber, downgrade, or reclassify any of them.

## Repository position

- Branch: `main`.
- HEAD: `d9ff3cca18b64da927fc34acd47e81522404fccb`.
- The IMPL-012 implementation and its records are uncommitted on top of that HEAD.
- No commit, push, deployment, or release was made.
- No SQL was applied to a live or shared database.

## Scope of this acceptance

This acceptance covers the reviewed implementation and working tree. It does not approve production provisioning, a live or shared migration, a hospitality route, or any screen. It does not close the eight residuals. It does not start IMPL-013.

## Next stage

**BOMI-IMPL-013 — Construction** is authorised to proceed subject to its approved scope and implementation controls. It has not been started by this record.
