# BOMI repository baseline reconciliation report (4 December 2026)

Date: 4 December 2026. This report reconciles the repository baseline after owner acceptance of **BOMI-IMPL-012** (2 December 2026) and **BOMI-IMPL-013** (Release 1 — P10 C1–C3 only, accepted 4 December 2026), continuing the earlier 1 December 2026 record in `docs/implementation/BOMI-REPOSITORY-RECONCILIATION-REPORT.md`.

Nature of this record: **inspection and documentation reconciliation only.** No application code, SQL, migration, database state, cloud resource, or Git history was modified, staged, committed, or pushed. All accepted implementation work and open residuals remain preserved intact.

---

## 1. Repository and Git baseline

Verified directly on 4 December 2026 (`git status --short --untracked-files=all`, `git log -n 5 --oneline`, `git diff --stat`):

- **Branch:** `main`, tracking `origin/main` (`0` ahead, `0` behind).
- **`HEAD` commit:** `d9ff3cca18b64da927fc34acd47e81522404fccb` (`"Record accepted IMPL-005 through IMPL-011 on the existing history."`).
- **Commit coverage:**
  - `BOMI-IMPL-001` through `BOMI-IMPL-011` (migrations `0001`–`0011`, policies `001`–`011`, and server modules `tenants`, `identity`, `organisation`, `evidence`, `workforce`, `workflow`, `finance`, `procurement`, `food-and-beverage`, `reporting`, `ai`) are committed at `HEAD` `d9ff3cca`.
  - **Accepted `BOMI-IMPL-012` (Hospitality) and `BOMI-IMPL-013` (Construction Release 1, P10 C1–C3), together with cross-package edits on shared migrations, Prisma schema, isolation harness, and documentation, remain completely uncommitted in the working tree.**

---

## 2. Attribution of modified tracked files (`13` files at pre-reconciliation baseline)

### A. Single-package modifications (`BOMI-IMPL-012` Hospitality)

| Path                                                | Verified diff summary                                                                                                                                                                                                  | Package attribution                                                                                                                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database/migrations/0006_grant_administration.sql` | Added `OR TG_TABLE_NAME = 'hospitality_permission_grants'` (`+1`).                                                                                                                                                     | `BOMI-IMPL-012` (edited in place after `d9ff3cc`; note `BOMI-IMPL-013` instead used `CREATE OR REPLACE` inside `0013_construction.sql`).                                                                                    |
| `database/migrations/0010_reporting_assurance.sql`  | Added 4 `hospitality` citation branches (`hospitality_room`, `hospitality_reservation`, `hospitality_stay`, `hospitality_maintenance`), permission check, and sales report `hospitality_reservation` check (`+26/-2`). | `BOMI-IMPL-012` (edited in place after `d9ff3cc`; subsequently superseded at runtime by `CREATE OR REPLACE bomi.reporting_require_source` in `0013_construction.sql`, though the table comment/DDL edit remains on `0010`). |
| `database/migrations/0011_ai_intelligence.sql`      | Added the same 4 `hospitality` citation branches and permission check (`+24/-2`).                                                                                                                                      | `BOMI-IMPL-012` (edited in place after `d9ff3cc`; subsequently replaced at runtime by `CREATE OR REPLACE bomi.ai_require_source` in `0013_construction.sql`).                                                               |
| `docs/implementation/BOMI-IMPL-005.md`              | Appended 1-sentence cross-reference recording `IMPL-012` adding `hospitality_permission_grants` (`+2`).                                                                                                                | `BOMI-IMPL-012`.                                                                                                                                                                                                            |

### B. Multi-package modifications (combined `BOMI-IMPL-012` + `BOMI-IMPL-013`)

These files accumulate changes across both accepted uncommitted packages and cannot be attributed to a single package alone without splitting hunks:

| Path                                             | Verified diff summary                                                                                                                                                                                                                                          | Package attribution               |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `database/prisma/schema.prisma`                  | Mirrors `0012_hospitality.sql` and `0013_construction.sql` through header `0013_construction.sql` (`+725/-...`).                                                                                                                                               | Combined `IMPL-012` + `IMPL-013`. |
| `scripts/database/tenant-isolation.mjs`          | Adds `0012`/`0013` migration/policy loading, `hospitality` cases, F1–F3 regression cases, `construction` cases, R9/TEMP/privilege assertions, linear version chains, baseline/project-auth reuse, and single-verification cases (`+4046/-...` combined delta). | Combined `IMPL-012` + `IMPL-013`. |
| `CHANGELOG.md`                                   | Adds 1 Dec (`IMPL-012` implementation/fixes), 2 Dec (`IMPL-012` acceptance & `IMPL-013` scope proposal), 3 Dec (`IMPL-013` implementation), and 4 Dec (`IMPL-013` R9 remediation & acceptance) entries (`+24`).                                                | Combined `IMPL-012` + `IMPL-013`. |
| `README.md`                                      | Reconciled current package acceptance line (`IMPL-001`–`IMPL-013` Release 1 accepted, `P10 C4–C12` deferred).                                                                                                                                                  | Combined `IMPL-012` + `IMPL-013`. |
| `docs/product/README.md`                         | Reconciled module acceptance status for Hospitality and Construction Release 1.                                                                                                                                                                                | Combined `IMPL-012` + `IMPL-013`. |
| `docs/architecture/system-context.md`            | Added Hospitality and Construction Release 1 acceptance status and `R9` summary.                                                                                                                                                                               | Combined `IMPL-012` + `IMPL-013`. |
| `docs/domains/industry-modules.md`               | Updated Hospitality and Construction implementation status cells (`+10/-...`).                                                                                                                                                                                 | Combined `IMPL-012` + `IMPL-013`. |
| `docs/implementation/approval-register.md`       | Updated `BOMI-IMPL-012` and `BOMI-IMPL-013` rows and summary text.                                                                                                                                                                                             | Combined `IMPL-012` + `IMPL-013`. |
| `docs/implementation/implementation-register.md` | Updated execution pointer, Execution Order table, Package Register, Boundaries, and Traceability for `IMPL-012` and `IMPL-013`.                                                                                                                                | Combined `IMPL-012` + `IMPL-013`. |

---

## 3. Attribution of untracked files and directories (`16` pre-reconciliation paths)

| Path                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Attribution                         | Classification                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `database/migrations/0012_hospitality.sql`, `database/policies/012_hospitality_rls.sql`, `apps/server/src/modules/hospitality/application/settle-hospitality-stay.ts`, `.spec.ts`, `docs/implementation/BOMI-IMPL-012.md`, `BOMI-IMPL-012-FOCUSED-REVIEW.md`, `BOMI-IMPL-012-F1-REMEDIATION-OPTIONS.md`, `BOMI-IMPL-012-F1-REMEDIATION.md`, `BOMI-IMPL-012-F1-SELF-REVIEW.md`, `BOMI-IMPL-012-F2-F3-RESOLUTION.md`, `BOMI-IMPL-012-ACCEPTANCE-REVIEW.md` | `BOMI-IMPL-012`                     | Accepted Hospitality implementation and closure/review trail (uncommitted).                                                                                                                                                                                            |
| `database/migrations/0013_construction.sql`, `database/policies/013_construction_rls.sql`, `apps/server/src/modules/construction/application/record-construction-progress.ts`, `.spec.ts`, `verify-construction-progress.ts`, `.spec.ts`, `docs/implementation/BOMI-IMPL-013-SCOPE.md`, `docs/implementation/BOMI-IMPL-013.md`                                                                                                                           | `BOMI-IMPL-013`                     | Accepted Construction Release 1 (P10 C1–C3) scope, implementation, R9/integrity remediation, and acceptance record (uncommitted).                                                                                                                                      |
| `zFunctional Specification and Future Engineering Instructions.txt`                                                                                                                                                                                                                                                                                                                                                                                      | Unattributed / Future specification | Tracked as preserved future product vision (`"Not Yet Authorised for Implementation"`). Not part of `IMPL-001`–`IMPL-013` and must not be committed with an implementation package without separate owner instruction (`BOMI-REPOSITORY-RECONCILIATION-REPORT.md` §3). |

---

## 4. Runtime and Codebase Verification of `IMPL-001`–`IMPL-013`

Inspecting `apps/server/src/`, `apps/web/src/`, `packages/`, and `database/` confirms:

1. **Database & Domain Core (`0001`–`0013`):** All 13 accepted packages exist cleanly as PostgreSQL tables, triggers, `SECURITY INVOKER`/`SECURITY DEFINER` functions, forced RLS policies, Prisma models, and single-command `application/*.ts` query functions across 13 `apps/server/src/modules/*` directories (`tenants`, `identity`, `organisation`, `evidence`, `workforce`, `workflow`, `finance`, `procurement`, `food-and-beverage`, `reporting`, `ai`, `hospitality`, `construction`).
2. **HTTP / Auth / Worker Gap:** `apps/server/src/bootstrap/app.module.ts` mounts **only `HealthController`** (`GET /health`). Zero domain HTTP controllers, route DTOs, HTTP auth guards over `openAuthorisedSession`, `pgmq` worker loops, or live R2 upload/download endpoints exist.
3. **PWA / Frontend Gap:** `apps/web/src/app/page.tsx` and `apps/web/src/app/api/health/route.ts` remain the only UI routes. Notably, `apps/web/src/app/page.tsx` (lines 17–27) is application source code and still renders `Package: BOMI-IMPL-001` / `Status: Foundation, not accepted`. Per documentation-only execution rules, `page.tsx` is preserved untouched in this reconciliation and is scheduled for replacement under the subsequent PWA operationalisation track (`PLAT-BIZ-API-PWA` in `docs/implementation/deferred-scope-register.md`, kept outside candidate `BOMI-IMPL-014`; `apps/web/README.md` notes this mismatch).
4. **Cross-cutting package-doc discrepancy:** `BOMI-IMPL-005.md` was updated with an `IMPL-012` one-liner (`hospitality_permission_grants`), while `IMPL-013` added `construction_permission_grants` inside `0013_construction.sql` via `CREATE OR REPLACE bomi.enforce_grant_administration` without altering accepted `0006_grant_administration.sql` or `BOMI-IMPL-005.md`. Both accepted packages' domain semantics remain unaffected.

---

## 5. Safe Git Handling Guidance (For Future Owner Authorisation)

No Git action is performed by this report. When the owner authorises committing accepted work:

1. Never reset, amend, or drop `d9ff3cca` (`HEAD`).
2. Stage `IMPL-012` + `IMPL-013` tracked modifications and untracked `IMPL-012` / `IMPL-013` / governance docs cleanly (either as one acceptance-baseline commit or two package-split commits: `IMPL-012` first, then `IMPL-013` + governance docs, noting shared files like `schema.prisma` and `tenant-isolation.mjs` span both).
3. Keep `zFunctional Specification and Future Engineering Instructions.txt` unstaged unless the owner explicitly instructs otherwise.
