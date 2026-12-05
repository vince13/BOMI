# BOMI-IMPL-012 — F2/F3 resolution and closure readiness

Status: **ACCEPTED AND CLOSED BY PROJECT OWNER.**
Date: 2 December 2026. Owner accepted and closed IMPL-012, including F1/F2/F3, on 2 December 2026; all eight residuals remain open. See `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`.
Authority: owner instruction to resolve the two outstanding focused-review findings and prepare IMPL-012 for the owner's acceptance decision.
Scope: documentation only. The F1 Option A′ implementation, its SQL, and its regression tests are unchanged by this task. No new implementation scope was introduced. No SQL was applied to a live or shared database. No commit, push, deploy, or release was made.

## 1. F2 — flag characterisation

### 1.1 Original issue

The focused review recorded F2 at `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md:231` and analysed it in section 3.7. The issue is the package record's description of `bomi.hospitality_record`:

- `docs/implementation/BOMI-IMPL-012.md:27` (pre-correction): "A database owner can set `bomi.hospitality_record` and insert a settlement, an outage, or a block in that transaction. The flag is not a hospitality permission."
- `docs/implementation/BOMI-IMPL-012.md:62–64` (pre-correction): "`bomi.hospitality_record` is a database-owner flag. It is not a hospitality permission. A database owner who sets `bomi.hospitality_record` and the session actor can insert the corresponding hospitality row in that transaction. The flag alone does not."

As a description of the mechanism, this was inaccurate. The focused review demonstrated that the flag is a custom USERSET GUC settable by the request role (P1), and that before remediation the request role could use it to bypass node and module-activation checks on three insertable tables (P3, P6b, P7b, P8b).

### 1.2 Evidence examined

- `database/migrations/0012_hospitality.sql:509–510`: the trigger now computes
  `trusted_record := current_user <> 'bomi_app' AND COALESCE(current_setting('bomi.hospitality_record', true), '') = 'open'`.
- `database/migrations/0012_hospitality.sql:512–540`: all four flag branches use `trusted_record`.
- `database/migrations/0012_hospitality.sql:542–556`: a direct request-role write falls through to the role, tenant/owner, scope, module, permission, and subsequent node/reference checks.
- `database/migrations/0012_hospitality.sql:789`, `:859`, `:907`: the three trusted helpers are `SECURITY DEFINER`; they set the flag at `:838`, `:887`, `:952` and clear it at `:851`, `:899`, `:959` around their own inserts.
- `database/policies/012_hospitality_rls.sql:32,33,38`: `bomi_app` holds `SELECT, INSERT` on room blocks, block releases, and maintenance; `:36` grants `SELECT` only on settlements.
- `database/migrations/0012_hospitality.sql:983–985`: helper `EXECUTE` is granted to `bomi_app`.
- Focused-review probes: P1 (request role sets the flag), P3/P6b/P7b/P8b (pre-remediation bypasses), P4/P5/P9 (tenant/RLS/privilege barriers that remained).
- F1 remediation record (`docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md`) and self-review (`docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md`), including the mutation check that fails against the pre-remediation trigger.

### 1.3 Exact correction

An additive, dated correction was placed in `docs/implementation/BOMI-IMPL-012.md`:

- A pointer at line 29, immediately after the original line 27 statement.
- A correction note under "Boundaries that remain" (lines 72–83), which states the four distinctions:
  1. the flag remains settable by any session, including `bomi_app`;
  2. the flag is inert for `bomi_app` because the trigger honours it only when `current_user <> 'bomi_app'`;
  3. the trusted path is the three `SECURITY DEFINER` helpers, whose effective role is the function owner and which perform their own checks before setting the flag;
  4. a trusted non-request owner/provisioning session can still set the flag and insert without the node and activation checks, and that retained trusted-owner capability is the open eighth residual.

The original sentences are preserved for history and are explicitly superseded by the correction note. The correction does not claim the flag was removed or restricted, and does not claim the trusted-owner capability was eliminated.

### 1.4 Resolution

**F2 is resolved.** The record now distinguishes the settable GUC, its inertness for `bomi_app`, the trusted helper path, and the retained trusted-owner residual. The inaccurate characterisation is corrected rather than deleted.

## 2. F3 — observation count

### 2.1 Original discrepancy

The focused review recorded F3 at `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md:232` and section 4: the completion report claimed **ten** design observations while enumerating **nine**.

The "ten" claim exists only in the completion hand-back, which is not a repository file. The only repository occurrence is the focused review's quotation of the finding. The authoritative enumeration is section 4, items 1–9.

### 2.2 Authoritative recount

| #   | Observation                                                                                                                                                       | Authoritative evidence                          | Finding label                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------- |
| 1   | An outage over an occupied room is refused indirectly by the block's double-booking check; a direct `requested` maintenance row does not take a room out of sale. | Section 6.1; `0012:502`, `:385–431`             | unnumbered design observation |
| 2   | The reservation quote is append-only and cannot be updated.                                                                                                       | Section 5.1; `0012:72`, `:497–499`              | unnumbered design observation |
| 3   | There is no in-ledger settlement reversal; a correction needs an owner-level ledger action outside the migration.                                                 | Section 5.2; repository-wide search             | F5                            |
| 4   | A block release carries no date and frees the whole block span.                                                                                                   | Section 5.3; `0012:121–131`, `:423–431`         | F4                            |
| 5   | The pre-remediation flagged early return skipped node and module-activation checks; Option A′ closes the request-role path.                                       | Section 3; F1                                   | F1                            |
| 6   | The server collapses distinct settlement failures into one client reason.                                                                                         | Section 6.2; `settle-hospitality-stay.ts:18–30` | F6                            |
| 7   | Report/AI citations check `hospitality.read` but not module activation.                                                                                           | Section 6.3; `0010:385–387`, `0011:440`         | F7                            |
| 8   | `reference_has_stay` holds a cancellation flag and `reference_room` is unused.                                                                                    | Section 6.4; `0012:660–661`, `:489`, `:711`     | F9                            |
| 9   | Maintenance may cite a shared asset with no permission or cross-module grant check.                                                                               | Section 6.5; `0012:633–646`                     | F8                            |

Nine distinct observations. No tenth item exists in the source, the probes, or the review. The ten was a counting error in the non-repository completion report.

### 2.3 Additional trace: the review's own closing parenthetical

The closing sentence of focused-review section 10 says "the nine design observations (F4–F9 and the two in sections 5.2–5.3)". That parenthetical actually enumerates eight: F4–F9 is six, and sections 5.2–5.3 are F5 and F4 again, so F4/F5 are double-counted while the two unnumbered observations (outage over an occupied room; append-only quote) are omitted. This is a presentation defect in that sentence, not evidence of a tenth observation. The section 4 list of nine governs and has been recorded in the disposition footer.

### 2.4 Exact correction

- `docs/implementation/BOMI-IMPL-012.md`: added a "Review reconciliation" section (line 60) recording the authoritative count as nine and stating that no observation was added, removed, merged, reclassified, or invented.
- `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md`: appended a dated "Disposition — 2 December 2026" footer (line 260) with the nine-item recount and the explanation of the eight-item parenthetical. The findings above the footer were not altered.

### 2.5 Resolution

**F3 is resolved.** The final count is **nine**. The discrepancy is explained by a counting error in the completion report and a separate eight-item parenthetical in the review; neither justifies deleting, merging, or reclassifying an observation.

## 3. Files changed

| File                                                    | Change                                                                                                                                                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/implementation/BOMI-IMPL-012.md`                  | Added the dated F2 correction pointer and note; added the "Review reconciliation" section recording nine observations (F3). Original historical sentences preserved. |
| `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md`   | Appended a dated disposition footer resolving F2 and F3 and explaining the nine-item recount. Findings unchanged.                                                    |
| `docs/implementation/BOMI-IMPL-012-F1-REMEDIATION.md`   | Updated the stale "F2 and F3 remain open" note to record their 2 December 2026 resolution. F1 evidence unchanged.                                                    |
| `docs/implementation/BOMI-IMPL-012-F1-SELF-REVIEW.md`   | Updated the stale F2/F3 sentence to record their resolution. F1 evidence unchanged.                                                                                  |
| `docs/implementation/BOMI-IMPL-012-F2-F3-RESOLUTION.md` | This report.                                                                                                                                                         |
| `CHANGELOG.md`                                          | Appended a 2 December 2026 entry recording the F2/F3 resolution, the unchanged F1 implementation, the eight open residuals, and the unchanged package status.        |

No source file, migration, policy, or test file was changed. In particular, `database/migrations/0012_hospitality.sql` and `scripts/database/tenant-isolation.mjs` are untouched by this task.

## 4. Verification

Documentation-only changes do not affect Prisma validation, typecheck, lint, or the test suites. No code, SQL, policy, or test was changed, so no test suite was rerun merely for ceremony. The last genuine verification remains the F1 remediation run recorded in `BOMI-IMPL-012-F1-REMEDIATION.md` and the self-review (all five verification commands exited 0; isolation 70 passed / 136 expected refusals). Those results are not re-presented as new results.

Checks actually run for this task:

| Check                                                                    | Result                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `git diff --check`                                                       | exit 0; no whitespace errors                                                                                                                                                                                               |
| Prettier check on the new report, `CHANGELOG.md`, and the F1 self-review | pass; all matched files use Prettier style. The package record, focused review, and F1 remediation record retain their pre-existing table/line formatting drift and were not reformatted, to avoid churn in dated records. |
| Consistency search for stale "F2/F3 remain open" statements              | pass; no stale open-status claim remains                                                                                                                                                                                   |
| Status line check at resolution time                                     | pass; `BOMI-IMPL-012.md` read `IMPLEMENTED. NOT ACCEPTED.` before the owner decision. It now records `ACCEPTED BY PROJECT OWNER` under `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`. |
| Residual count check                                                     | pass; eight residuals preserved (seven inherited plus the eighth hospitality residual)                                                                                                                                     |

Not run, deliberately:

- `pnpm db:validate`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:isolation` — no code or SQL changed; these suites are unaffected by documentation edits.

## 5. F1 confirmation

The Option A′ implementation remains exactly as reviewed:

- `database/migrations/0012_hospitality.sql` was not modified in this task.
- `scripts/database/tenant-isolation.mjs` was not modified in this task.
- The role-bound `trusted_record` condition, the four flag branches, the helper preservation, and the regression coverage remain unchanged.
- No contradictory evidence was discovered. The F2 correction describes the implemented behaviour; it does not reopen or contradict F1.
- No SQL was applied to a live or shared database.

## 6. Residuals

All eight residuals remain open, with their identifiers and descriptions preserved:

1. IMPL-002 session-actor exception.
2. IMPL-006 evidence migration-role insert residual.
3. IMPL-007 database-owner posting-flag residual.
4. IMPL-008 stock-flag residual.
5. IMPL-009 movement-cause residual.
6. IMPL-010 reporting-flag residual.
7. IMPL-011 `bomi.ai_record` residual.
8. IMPL-012 `bomi.hospitality_record` trusted-owner residual — description corrected by F2, not closed, renumbered, downgraded, or reclassified.

F2 and F3 are findings, not residuals. Their resolution does not close any residual.

## 7. Package status

**ACCEPTED AND CLOSED BY PROJECT OWNER.**

The owner accepted and closed IMPL-012 on 2 December 2026 on the evidence in `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`. This report did not itself accept or close the package. Acceptance does not close any residual and does not authorise deployment or a live/shared migration.

## 8. Next gate

No specific, evidence-backed blocker remains to the owner's acceptance decision. F2 and F3 are resolved with traceable evidence; F1 is unchanged, with its remediation and self-review evidence recorded and no contradictory evidence found; the eight residuals are recorded and open; the documentation is consistent.

**Recommendation: the owner may accept and close BOMI-IMPL-012, record that decision, and proceed to IMPL-013.** The open residuals and the production-owner deployment assumption carry forward as recorded; they are not F2/F3 or F1 blockers.

**Owner decision — 2 December 2026:** BOMI-IMPL-012 was accepted and closed, and IMPL-013 was authorised to proceed subject to its approved scope. IMPL-013 has not been started.
