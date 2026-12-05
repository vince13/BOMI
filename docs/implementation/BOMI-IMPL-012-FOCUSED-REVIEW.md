# BOMI-IMPL-012 focused security and design review

Date: 1 December 2026
Package: BOMI-IMPL-012 (Hospitality). Status is unchanged by this review: **IMPLEMENTED. NOT ACCEPTED.**
Nature of this document: a read-only review. No source file, migration, policy, test, register, acceptance record, or changelog line was modified. The only file created by this review is this report. No Git operation was performed. IMPL-013 is not started.

Evidence labels used throughout: **demonstrated** means the claim was observed in the probe run described in section 1; **inferred** means the claim is read from source and was not executed.

## 1. Scope and method

### In scope

1. The flagged early return on `bomi.hospitality_record` in `database/migrations/0012_hospitality.sql`: whether it permits a tenant or node isolation bypass, and whether it can be shown to be safe.
2. Reconciliation of the completion report's design-observation count, which claimed ten observations while enumerating nine.
3. The quote, settlement-reversal, and block-release properties named in the completion report.
4. The remaining design observations from the completion report.
5. Verification of the completion report's claims about the two defect fixes, the test runs, the package record, and the changelog.

### Out of scope

Nothing was remediated, re-verified beyond the probe run, re-classified, accepted, closed, or merged. The eight residuals were left open exactly as recorded. No production infrastructure was provisioned. The working tree was left as found apart from this one new file.

### Method

1. Source reading of `database/migrations/0012_hospitality.sql`, `database/policies/012_hospitality_rls.sql`, `database/migrations/0001`–`0011`, the corresponding policy files, `scripts/database/tenant-isolation.mjs`, `scripts/database/run-isolation.mjs`, `apps/server/src/modules/hospitality/application/settle-hospitality-stay.ts`, `docs/implementation/BOMI-IMPL-012.md`, and `CHANGELOG.md`.
2. Empirical probes. The committed isolation harness was copied unchanged to a disposable directory outside the repository (`/private/var/folders/vf/jbvmbhdx4bngkrxb3z17q1j80000gn/T/opencode/bomi-focused-review`), and a probe block was inserted immediately before `await peer.end();` (copy line 3862). The committed harness in the repository contains no probe text: a search for the probe marker in `scripts/database/tenant-isolation.mjs` returns zero matches.
3. Probe environment. Host loopback port publishing was refused in this environment, so the probes ran over a Docker network instead of a published port: container `bomi-review-pg` (postgres:16-alpine), container `bomi-review-node` (node:22-alpine, the repository mounted read-only at `/repo`, working directory `/work` holding the disposable copy), network `bomi-review-net`. Both containers and the network were removed after the run; the disposable copy was deleted; the run log was retained as evidence.
4. Exact command and result:

   ```text
   docker exec -e DATABASE_ADMIN_URL="postgresql://postgres:postgres@bomi-review-pg:5432/postgres" bomi-review-node node /work/scripts/database/tenant-isolation.mjs
   ```

   Exit code: **0**. Output: the full committed harness green — `session lifecycle: passed` and `tenant isolation: passed` — with the `[probe]` lines interleaved. Log: `/private/var/folders/vf/jbvmbhdx4bngkrxb3z17q1j80000gn/T/opencode/bomi-review-run.log`.
5. Controls. Every probe that expects a refusal is paired with an unflagged control executed against the same fixture, so a `REFUSED` result demonstrates that the check exists and an `ALLOWED` result demonstrates that the flag removes it. Probes without a control (P1, P4, P5, P9) are one-sided by construction.
6. Not run during this review: `db:validate`, `typecheck`, `lint`, `test`, the server build, and the web build. Nothing in the repository changed during this review, so the completion report's recorded results stand. The probe run itself re-executed the entire committed isolation harness, which passed.
7. The probe run used the same PostgreSQL major version as the recorded verification (PostgreSQL 16 in a throwaway container).

## 2. Repository state at review

- HEAD: `d9ff3cca18b64da927fc34acd47e81522404fccb` (`d9ff3cc Record accepted IMPL-005 through IMPL-011 on the existing history.`), branch `main`, in sync with `origin/main`.
- Pre-existing uncommitted IMPL-012 work, present before this review and left untouched:
  - Modified: `CHANGELOG.md`, `README.md`, `database/migrations/0006_grant_administration.sql`, `database/migrations/0010_reporting_assurance.sql`, `database/migrations/0011_ai_intelligence.sql`, `database/prisma/schema.prisma`, `docs/architecture/system-context.md`, `docs/domains/industry-modules.md`, `docs/implementation/BOMI-IMPL-005.md`, `docs/implementation/approval-register.md`, `docs/implementation/implementation-register.md`, `docs/product/README.md`, `scripts/database/tenant-isolation.mjs`.
  - Untracked: `apps/server/src/modules/hospitality/`, `database/migrations/0012_hospitality.sql`, `database/policies/012_hospitality_rls.sql`, `docs/implementation/BOMI-IMPL-012.md`, `zFunctional Specification and Future Engineering Instructions.txt`.
- Files created by this review: exactly one, `docs/implementation/BOMI-IMPL-012-FOCUSED-REVIEW.md`. No other path changed. The Git status observed after writing this report is reported alongside it to the owner.
- Disposable probe material (Docker containers, Docker network, temp copy directory) lived entirely outside the repository and was removed; the retained run log is outside the repository as well.

## 3. The flagged early return: security analysis

### 3.1 Mechanics

`bomi.enforce_hospitality_write()` (`database/migrations/0012_hospitality.sql:479`) is a `BEFORE INSERT OR UPDATE OR DELETE` trigger on all fifteen hospitality tables. Update and delete are refused unconditionally for every role (lines 494–499). Four insert branches read the custom GUC `bomi.hospitality_record`:

| Table | Gate | Lines | Behaviour when the flag is `open` |
| --- | --- | --- | --- |
| `hospitality_room_blocks` | `current_setting('bomi.hospitality_record', true) = 'open'` | 501–506 (return at 503–505) | Returns `NEW` after `refuse_room_double_booking` (line 502) still ran |
| `hospitality_maintenance` | same | 508–518 (return at 515–517) | Returns `NEW` after the kind whitelist (509–513) and the outage gate (512–514) still ran |
| `hospitality_block_releases` | same | 520–522 | Returns `NEW` immediately |
| `hospitality_stay_settlements` | flag **required**, then return | 524–529 | Requires the flag and returns `NEW` immediately |

Everything after line 529 runs only when none of those branches returned. On the flagged path the following checks are therefore **skipped**:

- `current_user = 'bomi_app'` (531–533);
- tenant and owner assignment plus their null checks (535–539);
- `organisation_scope_exists` (540–542) — but see 3.5, a separate trigger still enforces this;
- `module_is_active('hospitality', …)` (543–547);
- the permission mapping and `current_actor_holds_hospitality_permission` check (549–564);
- room-at-node reference check for blocks, housekeeping, and maintenance (618–628);
- asset-at-node reference check for maintenance (633–646);
- block-at-node reference check for releases (648–657).

`hospitality_housekeeping` is **not** flag-gated; it runs the full check sequence. The four gated tables are room blocks, maintenance, block releases, and stay settlements.

### 3.2 The flag is settable by the request role — demonstrated (P1)

Probe P1: a session running as the request role executed `set_config('bomi.hospitality_record', 'open', true)` and read back `"open"`.

```text
[probe] P1 the request role set bomi.hospitality_record to "open"
```

`current_setting`/`set_config` on a two-part custom GUC require no privilege; there is no `REVOKE`, `ALTER ROLE`, or other restriction on `bomi.hospitality_record` anywhere in `database/`. The only other references in the repository are the harness (`scripts/database/tenant-isolation.mjs:164` clears it, `:3657` sets it) and prose in `docs/implementation/BOMI-IMPL-012.md`. The three `SECURITY DEFINER` helpers set and clear it around their own inserts (`0012_hospitality.sql:827/840`, `876/888`, `941/948`), but nothing prevents a session from setting it directly. **The flag is not a database-owner boundary; it is a value any session can raise for itself.**

### 3.3 Why IMPL-012 differs from every earlier flagged module

The repository has used owner flags before. In each earlier package the flag is only a *gate* on a path the request role cannot otherwise reach, because the request role holds no `INSERT` grant on the gated tables:

| Package | Flag | Gate location | Request-role `INSERT` on gated tables | Flag usable by the app role to bypass checks? |
| --- | --- | --- | --- | --- |
| IMPL-006 | `bomi.grant_bootstrap` | `0006_grant_administration.sql:173–181` — the flagged branch is explicitly inside `IF CURRENT_USER <> 'bomi_app'` | n/a (owner-only branch) | No: the app role is excluded by the `CURRENT_USER` test |
| IMPL-007 | `bomi.journal_post` | `0007_finance.sql:405–417` | No — `GRANT SELECT ON finance_journals/finance_journal_lines` only (`007_finance_rls.sql:21–22`); no `INSERT` grant exists anywhere; journals are posted through `record_posted_journal`, `SECURITY DEFINER` (`0007_finance.sql:250`) | No |
| IMPL-008 | `bomi.stock_move` | `0008…sql` receipt/movement branches | No — `procurement_receipts`, `inventory_movements` are `SELECT` only (`008…rls.sql:28,33`) | No |
| IMPL-009 | `bomi.fb_record` | `0009…sql` production branches | No — `fb_production_batches`, `fb_production_consumptions` are `SELECT` only (`009…rls.sql:28–29`) | No |
| IMPL-010 | `bomi.reporting_record` | `0010_reporting_assurance.sql:457–459` | No — `GRANT SELECT ON management_reports` (`010…rls.sql:18`) | No |
| IMPL-011 | `bomi.ai_record` | `0011_ai_intelligence.sql:508–510` | No — the `ai_*` tables are `SELECT` only (`011…rls.sql:21–25`) | No |
| **IMPL-012** | `bomi.hospitality_record` | `0012_hospitality.sql:503,515,520,525` | **Yes** — `hospitality_room_blocks`, `hospitality_block_releases`, `hospitality_maintenance` are `GRANT SELECT, INSERT` (`012_hospitality_rls.sql:32,33,38`) with matching `INSERT` policies (`:101,106,129`) | **Yes — demonstrated** |

IMPL-012 is the only package where the flag early-returns out of a trigger that has subsequent isolation checks *and* the request role holds an insert privilege on the gated table. That combination is what the probes exercise.

### 3.4 Probe results

Fixture: Tenant A / Business B has a room, an unreleased block, and a `hospitality.record_maintenance` grant for `userA`; hospitality is not activated at Business B. Controls run first, without the flag; the flagged runs follow, in the same session and fixture.

| Probe | Condition | Result | Observed message |
| --- | --- | --- | --- |
| P1 | Request role sets the GUC | ALLOWED | reads back `"open"` |
| P2 (control) | No flag; maintenance at Business A naming a Business B room | REFUSED | `the room is not at this node` |
| **P3** | **Flag raised; same insert** | **ALLOWED** | — |
| P6 (control) | No flag; maintenance at Business B, hospitality not activated | REFUSED | `hospitality is not active at this node` |
| **P6b** | **Flag raised; same insert** | **ALLOWED** | — |
| P7 (control) | No flag; room block at Business A naming a Business B room | REFUSED | `the room is not at this node` |
| **P7b** | **Flag raised; same insert** | **ALLOWED** | — |
| P8 (control) | No flag; block release at Business A for a Business B block | REFUSED | `the room block is not at this node` |
| **P8b** | **Flag raised; same insert** | **ALLOWED** | — |
| **P4** | **Flag raised; session tenant B, row tenant A** | **REFUSED** | `organisation scope is not visible in this tenant` (23514) |
| **P5** | **Flag raised; node where `userA` holds no hospitality permission** | **REFUSED** | `new row violates row-level security policy for table "hospitality_maintenance"` (42501) |
| **P9** | **Flag raised; direct insert into `hospitality_stay_settlements` as the request role** | **REFUSED** | `permission denied for table hospitality_stay_settlements` |

The whole committed harness passed alongside these probes (`session lifecycle: passed`, `tenant isolation: passed`, exit code 0).

### 3.5 What the flag does not break — demonstrated

- **Cross-tenant writes remain refused (P4).** The flag returns early from `enforce_hospitality_write`, but `bomi.reject_unknown_organisation_scope()` is a separate `BEFORE INSERT` trigger attached per table (for maintenance at `0012_hospitality.sql:1084`, blocks at `:1025`, releases at `:1034`) and raises `organisation scope is not visible in this tenant` with SQLSTATE 23514 (`0002_organisation_hierarchy.sql:320–331`). The row-level `WITH CHECK` on `tenant_id = bomi.current_tenant_id()` (for example `012_hospitality_rls.sql:129–131`) is an independent second barrier.
- **Permission checks still bind the flagged path through RLS (P5).** `FORCE ROW LEVEL SECURITY` is set on all fifteen tables, and the `INSERT` policies require `bomi.current_actor_holds_hospitality_permission(…)` on the row's own scope. The trigger's own permission check at `0012_hospitality.sql:562` is skipped by the flag, but the policy is not.
- **Stay settlements cannot be inserted by the request role at all (P9).** `hospitality_stay_settlements` has `GRANT SELECT` only (`012_hospitality_rls.sql:36`) and a `SELECT` policy only (`:119`); there is no `INSERT` policy. The settlement path is `bomi.settle_hospitality_stay` (`0012_hospitality.sql:896`), which performs membership, activation, and permission checks (`:914–921`) before it raises the flag itself.

### 3.6 What the flag does break — demonstrated

Within one tenant, with the flag raised, the request role can:

1. write a maintenance row at its own node that names a **room, asset, or block belonging to a different organisational node** (P3, and by the same code path the asset check at 633–646 and the room check at 618–628);
2. write a **room block** over a room at another node (P7b);
3. write a **block release** that releases a block at another node (P8b);
4. write at a node where the **hospitality module is not activated** (P6b), bypassing `module_is_active` at 543–547.

The tenant/owner assignment at 535–539 is also skipped, but the row still carries `tenant_id` from the session and the scope trigger still validates the scope, so no tenant escape follows from that.

Node consistency for `hospitality_maintenance` exists **only** in the bypassed trigger: its foreign keys are `(tenant_id, room_id)` and `(tenant_id, asset_id)` (`0012_hospitality.sql:201` region), which tie the row to a tenant but not to a node. The flag therefore removes the entire node-consistency guarantee for these tables.

### 3.7 Disposition of this finding

The package record states (`docs/implementation/BOMI-IMPL-012.md:62–64`):

> `bomi.hospitality_record` is a database-owner flag. […] A database owner who sets `bomi.hospitality_record` and the session actor can insert the corresponding hospitality row in that transaction. The flag alone does not.

Both halves are contradicted by the probes: the **request role itself** sets the flag (P1), and with only the flag set — no owner involvement — the request role writes across node boundaries and at inactive-module nodes (P3, P6b, P7b, P8b).

This is **not** an ordinary residual. It is a demonstrated intra-tenant node-isolation and module-activation bypass on three insertable tables. It is also not a tenant-isolation bypass: the cross-tenant barriers held in P4 and P5. The distinction is recorded here precisely so the owner can decide; this review changes no classification and records no acceptance.

## 4. Reconciling nine observations with the claimed ten

The completion report claimed **ten** design observations and enumerated **nine**. The correct count is **nine**. The list below is the enumeration, with citations; no tenth observation has been invented to make the numbers match.

1. An outage is not refused over an occupied room by `record_hospitality_outage` itself; the guarantee holds indirectly because the inserted room block fires `refuse_room_double_booking` (`0012_hospitality.sql:502`, definition at `:385`, reservation test at `:409–422`) and raises `a room is already reserved`. Direct `hospitality_maintenance` rows do not take a room out of sale. (Detailed in section 6.)
2. The reservation quote is append-only (`quoted_amount numeric(20,4) NOT NULL CHECK (quoted_amount > 0)`, `0012_hospitality.sql:72`; all `UPDATE` refused at `:497–499`; no rate plan by design, comment at `:5`). (Section 5.)
3. There is no in-ledger settlement reversal (`database/` contains no reverse/storno/correct function; the only match for `revers` in migrations is `0009_food_and_beverage.sql:230`, which states a return does *not* post a reversing journal). (Section 5.)
4. A block release carries no date and frees the whole block span (`hospitality_block_releases`, `0012_hospitality.sql:121–131`; `UNIQUE (tenant_id, block_id)` at `:130`; release exclusion at `:423–431`). (Section 5.)
5. The flagged early returns skip node and owner checks (`0012_hospitality.sql:503,515,520,525`). (Section 3 — now demonstrated, and stronger than originally stated.)
6. The server collapses distinct database failures into one client reason (`settle-hospitality-stay.ts:18–30`). (Section 6.)
7. Report and AI citation check `hospitality.read` but not module activation (`0010_reporting_assurance.sql:385–387`, `0011_ai_intelligence.sql:440`; activation is checked only for `construction`, `0010:218`, `0011:272`). (Section 6.)
8. A misleading variable name around line 654 of the trigger — precisely at `0012_hospitality.sql:660–661`. (Section 6.)
9. Citing a shared asset needs no cross-module grant check (`0012_hospitality.sql:633–646`). (Section 6.)

The discrepancy is a counting error in the completion report, and the correct number is nine.

## 5. Quote, reversal, and block release

### 5.1 The quote cannot be rewritten — confirmed

- `quoted_amount` is `NOT NULL CHECK (quoted_amount > 0)` (`0012_hospitality.sql:72`).
- `enforce_hospitality_write` refuses `UPDATE` for every hospitality table and every role (`:497–499`), so no update path exists in the migration; there is no rate plan or channel (`:5`).
- Settlement must equal the quote: the settlement trigger requires `NEW.amount = quoted` (`:771–773`), and `settle_hospitality_stay` additionally requires the currency to match (`:930–933`) and the posted journal's debits to equal the quote (`:934–940`).
- The harness covers a rewritten quote (recorded at `docs/implementation/BOMI-IMPL-012.md:56`).

Verdict: the property holds as described.

### 5.2 No in-ledger settlement reversal — confirmed

- No migration defines a reversal, storno, correction, or amendment function for journals or settlements.
- `hospitality_stay_settlements` carries `UNIQUE (tenant_id, departure_id)` and `UNIQUE (tenant_id, journal_id)` (`0012_hospitality.sql:177–178`), so one departure settles exactly once; a second settlement is refused by the unique key (the case the second defect fix made observable, see section 7).
- A refund outside the shared ledger is explicitly out of scope (`docs/implementation/BOMI-IMPL-012.md:13`).

Consequence (inferred): correcting a posted settlement requires an owner-level ledger correction outside this migration. That is a design property of the accepted finance architecture, not an IMPL-012 defect; the observation stands as a design observation.

### 5.3 A block release frees the whole span — confirmed

- `hospitality_block_releases` has no date column (`0012_hospitality.sql:121–131`) and `UNIQUE (tenant_id, block_id)` (`:130`), so a block is released at most once and the release cannot be dated.
- `refuse_room_double_booking` ignores any block that has **any** release row, with no date comparison (`:423–431`: `AND NOT EXISTS (SELECT 1 FROM public.hospitality_block_releases AS release WHERE release.tenant_id = block.tenant_id AND release.block_id = block.id)`).
- `release_hospitality_outage` (`:848`) inserts the release and a `returned_to_service` maintenance row and clears the flag (`:888`).

Consequence (inferred): releasing a block made for part of a span frees the entire span, including dates before the release was recorded. The observation stands as a design observation; the probes P8/P8b additionally show that on the flagged path the release need not even be recorded at the block's own node.

## 6. Remaining observations

1. **Outage over an occupied room — holds, indirectly (confirmed).** `record_hospitality_outage` (`0012_hospitality.sql:778–846`) validates its arguments (`:813`) and then inserts maintenance plus the matching room block (`:831`, `:837`); it does not test occupancy itself. The block insert fires `enforce_hospitality_write` → `refuse_room_double_booking` (`:502`), which refuses overlapping live reservations (`:409–422`). So `docs/implementation/BOMI-IMPL-012.md:17` ("a reservation that overlaps an unreleased block or an outage" is refused) is accurate for reservations. A directly inserted `kind = 'requested'` maintenance row (`:509`) does not take a room out of sale at all.
2. **Server error mapping collapse — confirmed (low).** `settle-hospitality-stay.ts:23–24` maps only `23514` + `"must match the reservation"` to `hospitality_settlement_mismatch`; `:26–27` maps every `42501`, `23514`, and `23505` to `hospitality_access_not_granted`. An RLS denial, a node mismatch, and a foreign-key conflict are indistinguishable to the client. The code fails closed and leaks no detail; the cost is diagnosability only.
3. **Citation checks permission but not activation — confirmed with qualification (low).** The report and AI citation paths check `current_actor_holds_hospitality_permission('hospitality.read', …)` (`0010_reporting_assurance.sql:385–387`, `0011_ai_intelligence.sql:440`) but never call `module_is_active`; the only module-name rejection in either file is `construction` (`0010:218`, `0011:272`). A hospitality citation can therefore succeed at a node where hospitality is inactive. Permission is checked; activation is not.
4. **Misleading variable names — confirmed (cosmetic).** At `0012_hospitality.sql:660–661` the value `reference.has_cancellation` is selected `INTO reference_has_stay`, then used at `:669` to refuse check-in on a cancelled reservation. The logic is correct — the message reads `a cancelled reservation is not checked in` — but the variable name inverts the meaning; the same variable correctly holds `has_stay` at `:605`. Separately, `reference_room` is declared at `:489` and assigned at `:711` but never read. Both are readability defects with no behavioural effect.
5. **Citing a shared asset requires no cross-module grant — confirmed with qualification (low).** The maintenance asset reference (`0012_hospitality.sql:633–646`) checks only that the asset's scope equals the row's scope. It calls neither `bomi.current_actor_holds_supply_permission('asset.read', …)` — which the report and AI citation paths do call for the same asset (`0010_reporting_assurance.sql:362`, `0011_ai_intelligence.sql:416`) — nor `bomi.current_actor_may_cross_module`, the `module_access_grants` reader (`0002_organisation_hierarchy.sql:370–393`), which the same migration *does* require one row later when linking a reservation to a food order (`0012_hospitality.sql:719–724`). The claim holds for `hospitality_maintenance.asset_id`; note that the report/AI asset citation paths check a permission grant, not `module_access_grants`, so the phrase "no `module_access_grants` check" is accurate only of the maintenance citation path.

## 7. Verification of the completion report

### 7.1 Defect 1 — the trigger condition (fixed correctly)

The original defect was a combined condition `TG_TABLE_NAME = 'hospitality_maintenance' AND NEW.asset_id IS NOT NULL`: PostgreSQL resolves `NEW.asset_id` while initialising the whole condition, so tables without that column failed. The fix nests the table test as its own statement (`0012_hospitality.sql:630–646`) with an explanatory comment at `:630–632`. A repository-wide search for the combined pattern (`TG_TABLE_NAME = '…' AND NEW.…`) returns no matches, so the pattern is not repeated elsewhere. In the probe run the full harness — which inserts on every hospitality table — passed, and the controls P2/P6/P7/P8 refused exactly as designed, which requires the fixed branch to be reachable and correct.

### 7.2 Defect 2 — the flagged settlement case (fixed correctly)

`scripts/database/tenant-isolation.mjs:3645` asserts `settlementJournal.rows.length === 1` ("a departure did not settle exactly once"); the comment at `:3658–3659` records that the cited journal carries 100 of debits while the departure's reservation quotes 80, and the failure message at `:3666` is self-describing ("a flagged settlement skipped the reservation"). Previously the case died on the unique key before the rule it named could run. The probe run passed this case as part of the green harness.

### 7.3 Recorded suite results

The completion report and `CHANGELOG.md:48` record Prisma validation, typecheck, lint, 66 tests, and tenant isolation on PostgreSQL 16.16 as passing. This review did not re-run those commands (nothing in the repository changed during the review). The probe run re-executed the complete committed isolation harness, exit code 0, `session lifecycle: passed`, `tenant isolation: passed`. `pnpm format:check` continues to fail on 47 files repository-wide; that failure is pre-existing at HEAD, is not part of CI, and was deliberately not reformatted.

### 7.4 Records and registers

- `docs/implementation/BOMI-IMPL-012.md:3` still reads `Status: **IMPLEMENTED. NOT ACCEPTED.**` — unchanged.
- The eighth residual is recorded at `:62–64`; its wording is factually understated in the two respects shown in section 3.7. This review does not edit it.
- `CHANGELOG.md:47–48` contain the implementation and defect-correction entries — unchanged.

### 7.5 Discrepancies found in the completion report

1. The report claims **ten** design observations and enumerates **nine**. Correct count: nine (section 4).
2. The report's residual description of `bomi.hospitality_record` ("a database-owner flag", "the flag alone does not") is contradicted by P1 and P3/P6b/P7b/P8b (section 3.7).

## 8. Findings by severity and disposition

| # | Severity | Finding | Evidence | Disposition |
| --- | --- | --- | --- | --- |
| F1 | **High** | `bomi.hospitality_record` is settable by the request role and, once set, the early returns at `0012_hospitality.sql:503,515,520` skip node/reference and module-activation checks on three tables the request role can insert into. Intra-tenant node isolation and module activation are bypassable. | Demonstrated: P1, P3, P6b, P7b, P8b, with controls P2, P6, P7, P8; source lines in 3.1–3.6 | Owner decision required before acceptance. Not remediated, not reclassified, no record changed by this review |
| F2 | Medium | The package record mischaracterises the flag as a database-owner boundary and states "the flag alone does not", which the probes disprove. | `BOMI-IMPL-012.md:62–64` vs P1/P3 | Correct the wording at the owner's direction; this review does not edit the record |
| F3 | Medium | The completion report claims ten design observations; nine exist. | Section 4 | Correct the count at the owner's direction |
| F4 | Low | A block release frees the entire block span and carries no date. | `0012:121–131`, `:423–431` (section 5.3) | Design observation; open for owner judgement |
| F5 | Low | No in-ledger settlement reversal; a wrong settlement cannot be corrected inside the migration. | Section 5.2 | Design observation; consistent with the accepted finance architecture |
| F6 | Low | Server collapses all settlement failures into `hospitality_access_not_granted`. | `settle-hospitality-stay.ts:26–27` (section 6.2) | Design observation |
| F7 | Low | Report/AI citation checks `hospitality.read` but not module activation. | `0010:385–387`, `0011:440`, `0010:218`, `0011:272` (section 6.3) | Design observation |
| F8 | Low | Maintenance may cite a shared asset with no permission or cross-module grant check, unlike the report/AI path and the food-order link. | `0012:633–646` vs `0010:362`, `0011:416`, `0012:719–724` (section 6.5) | Design observation |
| F9 | Low | `reference_has_stay` holds a cancellation flag at `0012:660–661`; `reference_room` (`:489`, `:711`) is dead. | Section 6.4 | Cosmetic; no behavioural effect |

F1 is the finding that governs the acceptance decision. The seven residuals inherited from IMPL-002/006/007/008/009/010/011 and the eighth residual `bomi.hospitality_record` remain open and unchanged by this review.

## 9. Remediation required before acceptance

Nothing below was implemented. These are the options the owner may choose from; each would need its own authorised package.

1. **Keep the gate, drop the bypass (preferred):** make the flag branches return only after the node/reference checks (618–646), the block check (648–657), and `module_is_active` (543–547) have run — or re-run those checks inside each flagged branch. This preserves the flag's purpose (letting `SECURITY DEFINER` helpers insert) while restoring node and activation integrity.
2. **Role-bind the flag:** mirror the IMPL-006 pattern (`0006_grant_administration.sql:173`) so the flagged direct-insert path is refused when `CURRENT_USER = 'bomi_app'`, leaving the flag usable only inside the definer helpers. Section 3.2 shows a GUC alone cannot be a boundary, so this must be paired with a role test, not offered on its own.
3. **Remove the insert grants:** revoke `INSERT` on `hospitality_room_blocks`, `hospitality_block_releases`, and `hospitality_maintenance` (`012…rls.sql:32,33,38`) and route all writes through `SECURITY DEFINER` functions, as settlements already are. This is the strongest option but changes the write surface of three tables.
4. **Accept with a corrected record:** if the owner judges intra-tenant node isolation on flagged writes acceptable, the residual text at `BOMI-IMPL-012.md:62–64` must first be corrected to state what is actually true — the request role can raise the flag itself, and the flagged path skips node and activation checks — and the acceptance must name that exposure explicitly.
5. **Regression coverage:** whatever option is chosen, the control/flag pairs from section 3.4 (at minimum P2/P3, P6/P6b, P7/P7b, P8/P8b, plus P4, P5, P9) belong in the committed isolation harness so the behaviour cannot silently change. The committed harness currently contains none of them.

## 10. Recommendation

**Do not accept BOMI-IMPL-012 in its current state.** The two recorded defects were fixed correctly and the full verification record is credible — the committed harness passed again, exit code 0, alongside the probes. However, F1 is a demonstrated intra-tenant node-isolation and module-activation bypass that the package record currently describes incorrectly (F2), and the completion report's observation count is wrong (F3).

The owner should direct one of the remediation options in section 9, or explicitly reclassify the eighth residual with corrected wording under option 4, before any acceptance decision. The nine design observations (F4–F9 and the two in sections 5.2–5.3) remain observations and need no code change on their own.

After this report: no other file was modified, no remediation was implemented, IMPL-012's status is unchanged, no acceptance was recorded, and IMPL-013 was not started. This review now waits for the owner's decision.

## Disposition — 2 December 2026

F2 and F3 are resolved without altering the findings above.

- **F2** is resolved by the dated correction note in `docs/implementation/BOMI-IMPL-012.md` under "Boundaries that remain". The current position is: the flag remains settable by any session but is inert for `bomi_app`; the trusted path is the three `SECURITY DEFINER` helpers; the trusted non-app owner path remains the open eighth residual. The original "database-owner flag" and "the flag alone does not" sentences are preserved as history and superseded by that note.
- **F3** is resolved as **nine**, not ten. The authoritative enumeration is section 4, items 1–9: the outage-over-occupied-room property (6.1), the append-only quote (5.1), no in-ledger reversal (5.2/F5), whole-span block release (5.3/F4), the flagged early return (F1), server error collapse (6.2/F6), citation without activation (6.3/F7), the misleading variable names (6.4/F9), and the shared-asset citation (6.5/F8). No observation was deleted, merged or reclassified.
- The closing sentence of section 10 parenthetically enumerates eight (F4–F9 plus sections 5.2–5.3, which double-counts F4/F5 and omits the two unnumbered observations). The section 4 list of nine governs; the parenthetical is not a tenth observation. The completion report's "ten" is therefore a non-reproducible counting error, not a missing item.
- Evidence and the full recount: `docs/implementation/BOMI-IMPL-012-F2-F3-RESOLUTION.md`.
- **Owner decision — 2 December 2026:** BOMI-IMPL-012 was accepted and closed with F1, F2 and F3 resolved and all eight residuals remaining open. See `docs/implementation/BOMI-IMPL-012-ACCEPTANCE-REVIEW.md`.
