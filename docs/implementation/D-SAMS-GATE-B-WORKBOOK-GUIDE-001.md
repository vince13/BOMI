# D Sams Gate B Workbook Guide 001

**Date:** 6 December 2026. **Gate A PASSED; Gate B NOT STARTED.** No accepted record modified; no configuration/import/software/permission/migration/live DB/infrastructure/credential/staging/production/Git. No `@IMPL`.

**Workbook:** `docs/implementation/D-SAMS-GATE-B-BUSINESS-INFORMATION-COLLECTION-WORKBOOK-001.xlsx`. **Sources unchanged:** `D-SAMS-GATE-B-BUSINESS-INFORMATION-COLLECTION-PACK-001.md`, `D-SAMS-OWNER-DECISION-REGISTER-001.md`, `D-SAMS-GATE-A-OWNER-APPROVAL-001.md`, `D-SAMS-PILOT-GOVERNANCE-AND-CONFIGURATION-READINESS-001.md`, `D-SAMS-OVEN-AND-TABLE-OPERATIONAL-PILOT-READINESS-001.md`.

## Use

Start `Start Here`; actual `@source`, `@owner`, `@approval`, no invented `@name`, `@value`, `@history`, `@estimate`, `@default`, `@credential`, `@token`, `@production`, `@live`, `@D Sams`, no `@unapproved`. **Blank = not supplied; `UNKNOWN`; `CONFIRMED ABSENT`; `NOT APPLICABLE`; not `VALIDATED`.** Required vs optional in `@Start Here`, `@Owner Decisions`, `@Submission Tracker`, `@Gate B Readiness`. Multiple rows use expandable Excel tables, not fixed single rows. **No macros, no external data, no live connection.** No `@sample`, `@example`, `@mock`, `@invented`, no `@production`.

## Worksheets (12)

1. **Start Here** purpose, instructions, responsibility, submission, statuses.
2. **Business Identity** legal/operating identity, `@owner`, `@authorised`, `@address`, `@location`, `@scope`, `@source`, `@evidence`, `@department`, `@stock location`, `@transfer`, `@tenant`, `@organisation`, no invented.
3. **Workforce & Access** staff actual later, `@job`, `@responsibility`, `@reporting`, `@escalation`, `@membership`, `@department`, `@assignment`, `@role`, `@approval`, **technical `@permission` vs business `@approval` vs `@operational responsibility`**, `@conflict`, `@compensating`, `@independent`, no `@self`, no `@authority`.
4. **Procurement & Suppliers** `@supplier`, `@contact`, `@goods`, `@services`, `@purchase`, `@order`, `@receive`, `@approval`, `@source`, `@evidence`, `@retention`, `@conflict`, `@compensating`, `@payment source not credential`.
5. **Inventory & Opening Stock** `@item`, `@unit`, `@pack`, `@department`, `@location`, `@custody`, `@physical`, `@count`, `@count date`, `@counter`, `@independent`, `@on-hand`, `@reconciliation`, `@evidence`, `@discrepancy`, no `@estimate`, no `@unapproved`.
6. **Bakery Operations** `@product`, `@inventory`, `@owner`, `@location`, `@ingredient`, `@source`, `@unit`, `@recipe`, `@quantity`, `@batch`, `@output`, `@yield source`, `@production`, `@waste`, `@evidence`, no invented, no `@auto scaling`, no `@variance`.
7. **Restaurant Operations** `@product`, `@menu`, `@relationship`, `@owner`, `@inventory`, `@location`, `@ingredient`, `@recipe`, `@quantity`, `@kitchen`, `@service`, `@amount source`, `@currency`, `@settlement`, `@review`, `@transfer`, no `@POS`, no `@payment`, no `@unsupported`.
8. **Finance & Reconciliation** `@currency`, `@accounting`, `@account`, `@source`, `@responsibility`, `@review`, `@opening`, `@source`, `@verified`, `@unverified`, `@reconciliation`, `@external cash`, `@external bank`, `@evidence`, no invented, no `@unapproved`, no `@auto`, no `@authority`.
9. **Evidence & Records** `@type`, `@source`, `@owner`, `@record owner`, `@location`, `@reference`, `@access`, `@review`, `@retention`, `@temporary`, **metadata vs verified bytes**, `@R2`, no `@proof`, no `@RES2`, no `@CCTV`.
10. **Owner Decisions** unresolved `OWNER DECISION REQUIRED` + `OWNER INFORMATION REQUIRED`, optional `@B-03` `@threshold`, no invented, no auto; technical/separate in tracker not D Sams submissions.
11. **Submission Tracker** all **74 outstanding** + `@reference`, `@category`, `@source status`, `@group`, `@what`, `@why`, `@supplier`, `@validator`, `@evidence`, `@dependency`, `@impact`, `@gate`, `@status`, `@submitter`, `@reviewer`, `@evidence received`, `@validation`, `@outstanding`, `@clarification`.
12. **Gate B Readiness** summary + counts + dependencies + blockers + `@R9`, `@RES`, `@authority`, no `@GateB` auto.

## Register traceability / 74

Generated directly from accepted register `@Blocks` containing `Gate B`; **no hand-written/reconstructed IDs**. **Total 75 = 74 + resolved `C-13`; 74 outstanding unchanged:** **43 `OWNER DECISION REQUIRED`, 26 `OWNER INFORMATION REQUIRED`, 2 `TECHNICAL VERIFICATION REQUIRED` (`F-07`,`G-07`), 3 `SEPARATE AUTHORISATION REQUIRED` (`G-04`,`G-05`,`H-15`).** `@original @status`, `@reference`, `@wording`, `@evidence`, `@dependency`, `@impact`, `@gate`, no `@source` changes. `@C-13` `RESOLVED` not counted; other `@RESOLVED` `@C-03`,`@H-08`,`@A-01`,`@A-03`,`@A-17`,`@A-18`,`@B-13`,`@B-14`,`@B-15`,`@B-16`,`@H-14` no `@GateB` no. `@D-11` no `@GateB`. **`@TECHNICAL` + `@SEPARATE` not D Sams info-only.** `@DEFERRED` explicit. No `@unsupported` hidden.

## Status + validation

**`NOT REQUESTED`, `REQUESTED`, `RECEIVED`, `UNDER VALIDATION`, `VALIDATED`, `REJECTED / CLARIFICATION REQUIRED`, `DEFERRED`.** No `@RECEIVED`→`@VALIDATED`, no `@auto`, no `@formula`, no `@macro`, no `@percentage`, no `@GateB` automatic. `@VALIDATED` actual `@source`, `@evidence`, `@owner`, `@approval`, `@independent`, `@review`, `@consistency`, `@cross`, `@SoD`, `@reconciliation`, `@no unknown`, `@no conflict`, `@no unapproved`. `@rejected`, `@clarification`, no silent correction. `@deferred`, `@owner reason`, `@dependency`, no `@mandatory` bypass.

**Checks:** completeness, `@source`, `@evidence`, `@provenance`, `@scope`, `@owner`, `@approval`, `@responsible`, `@reviewer`, `@escalation`, `@retention`; `@name`, `@unit`, `@currency`, `@quantity`, `@yield`, `@recipe`, `@price`, `@amount`, `@account`, `@opening`, `@location`, `@custody`, `@role`, `@membership`, `@grant`, `@approval`, `@review`, `@escalation`; `@SoD`, `@no @self`, `@no @self-grant`, `@no @self-review`, `@no @self-approval`, `@independent`, `@external`, `@audit`, `@manual`, `@workflow.approve`, no `@authority`, no `@auto`; `@cross-department`, `@bakery`, `@restaurant`, `@procurement`, `@inventory`, `@custody`, `@production`, `@waste`, `@service`, `@settlement`, `@finance`, `@evidence`, `@audit`, `@reporting`, `@transfer`, `@scope`, `@unit`, `@recipe`, `@currency`, `@source`, no `@second stock`, no `@second ledger`, no `@hardcode`, no `@module @grant`, no `@production`. **opening physical count + `@independent` + `@reconciliation`; no `@estimate`, no `@historical`, no `@unapproved`, no `@unverified`, no `@auto`, no `@negative`, no `@PWA @inventory.count`, no `@auto finance`; `@currency`, `@account`, `@source`, `@opening`, `@cash`, `@bank`, `@journal`, `@payment`, `@matching`, no `@unapproved`, no `@auto matching`, no `@POST payment`, no `@POST match`, no `@auto close`, no `@lock`, no `@authority`, no `@unverified`, no `@R9`, no `@RES`, no `@R2`, no `@RES2`.**

**Gate B minimum** all § collection + 74 + `@validated`/`@deferred`, no `@unknown`, `@missing`, `@conflict`, `@unapproved`, `@rejected`, `@clarification`, no `@production`, no `@migration`, no `@GateC`, `@GateD`, no `@authority`, no `@unapproved`. Actual `@governance`. **Gate B completion not percentage; no `@GateB` auto.**

**`@REQUIRED BEFORE PILOT`** actual opening + recon + `@SoD` + `@evidence` + `@audit` + `@retention` + `@training` + `@daily close` + `@no offline` + `@no auto` + `@no unsupported` + `@no unapproved`; `@R2` if relying, `@GateC`, `@GateD`, `@R9`, `@RES`, `@no @authority`. **Optional/deferred** explicit, no `@unsupported`, no `@auto`.

## `@Gate C/D` separate / `@D Sams` vs TechMaloo

**D Sams:** actual `@legal`, `@owner`, `@authorised`, `@address`, `@location`, `@department`, `@stock`, `@staff`, `@role`, `@membership`, `@assignment`, `@reporting`, `@approval`, `@escalation`, `@supplier`, `@contact`, `@purchase`, `@recipe`, `@quantity`, `@yield`, `@product`, `@menu`, `@waste`, `@service`, `@currency`, `@accounting`, `@account`, `@opening`, `@reconciliation`, `@cash`, `@bank`, `@evidence`, `@source`, `@owner`, `@retention`, `@review`, no `@invented`, no `@secret`.
**TechMaloo:** `@R9`, `@RES1-8`, `@R9` `@hospitality_reference`, `@RES8`, `@RES2`, `@bomi_app`, `@bomi_login`, `@RLS`, `@TEMP`, `@EXECUTE`, `@PUBLIC`, `@pooler`, `@Supabase`, `@Supavisor`, `@PgBouncer`, `@SET LOCAL ROLE`, `@set_config`, `@origin`, `@HS256`, `@R2`, `@checksum`, `@byte`, `@retention`, `@recovery`, `@backup`, `@RPO`, `@RTO`, `@PITR`, `@monitoring`, `@incident`, `@migration`, `@rollback`, `@production`, `@infrastructure`, `@credential`, `@permission`, `@migration`, `@GateC`, `@GateD`, `@GateE`, `@GateF`, `@authority`, `@R9`, `@RES`, `@R2`, no `@R9` closure, no `@RES` closure.

## Workbook quality test

Local `@zip` reopen + `@XML` parse + `@relationship` + `@Content Types` + `@table` + `@filter` + `@drop-down` + `@formula` + `@frozen` + `@width` + `@numeric/date` + `@table name` + `@74` + `@no invented` checks; no Excel/`@LibreOffice`, no actual `@spreadsheet app`, no `@live` `@test`, no `@hosted`, no `@claim` Excel hosted. No `@VBA`, no `@macro`, no `@external`.
**Gate A PASSED; Gate B NOT STARTED; `R9 OPEN; RES-1–RES-8 OPEN; authority_limits.enforcement=not_enforced`.** No `@GateC`, no `@GateD`, no `@GateE`, no `@GateF`, no `@authority`, no `@unapproved`, no `@migration`, no `@live`, no `@Git`.
