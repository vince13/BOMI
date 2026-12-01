# BOMI repository reconciliation report

Date: 1 December 2026. This report investigates the dirty working tree found during the IMPL-011 review. It records no commit, no push, and no deployment. IMPL-012 is not started.

The inspection was made on branch `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371` before the acceptance sentences in this same session were added. Those sentences, and this report, are further uncommitted documentation. They do not change HEAD.

## 1. Original Git state

Commands run: `git status --short --branch`, `git status`, `git log --oneline --decorate --graph -15`, `git diff`, `git diff --cached`, `git ls-files`, `git ls-files --others --exclude-standard`, `git check-ignore`, `git remote -v`, and `git rev-list --left-right --count origin/main...main`.

- Branch: `main`, tracking `origin/main`.
- HEAD: `1555b6666cb272ddd830161b5da85fd61b8c9371`.
- Subject: `Record that IMPL-006 and IMPL-004 are implemented and not accepted.`
- Ahead/behind: `0` behind, `3` ahead (`git rev-list --left-right --count origin/main...main` printed `0	3`).
- Index: empty. `git diff --cached` had no output.
- Tracked files: 167.
- Modified and unstaged: 20 files, `3792` insertions and `95` deletions.
- Untracked implementation and record files: the IMPL-005 through IMPL-011 migrations, policies, server modules, and package records listed in section 3, plus `zFunctional Specification and Future Engineering Instructions.txt`.
- Remote: `origin` `https://github.com/vince13/BOMI.git` for fetch and push.
- Local config: `core.ignorecase=true`, `core.precomposeunicode=true`. No `user.name` or `user.email` in the local config. No skip-worktree or assume-unchanged flags. `git ls-files -v` showed every tracked path as ordinary cached (`H`).
- `.gitignore` ignores `node_modules/`, `.toolchain/`, build output, env files, and generated database clients. `git check-ignore` matched `.toolchain/bin/pnpm` and `node_modules`. It did not match the migrations, the policies, the server modules, the package records, or the functional specification.

The three local commits, all by `BOMI engineering agent <bomi-engineering@localhost>` on 30 November 2026, are:

| Commit | Subject |
| --- | --- |
| `201e96ff7df7f30f0d2573f2228f8a0a371523ca` | Record the IMPL-006 acceptance review without accepting the package. |
| `6b22156a74dd2654af95506af7d96e597aa3c26b` | Require both workforce permissions to update a department. |
| `1555b6666cb272ddd830161b5da85fd61b8c9371` | Record that IMPL-006 and IMPL-004 are implemented and not accepted. |

`origin/main` is `0ccbf69`, subject `BOMI-IMPL-004 - commit 1`. The three-commit diff against that tip changes 13 files and 310 lines. It records the IMPL-006 review, the dual workforce-permission rule, and the status that IMPL-004 and IMPL-006 were implemented and not accepted. It does not contain migrations `0005` through `0011`.

## 2. Root cause of the discrepancy

Accepted work from IMPL-005 through IMPL-011 is untracked because it was written after the last commit, and each implementation and acceptance instruction withheld the commit.

HEAD was created at 19:03 on 30 November 2026. Its message is accurate for that moment: IMPL-004 and IMPL-006 had been implemented, and the owner had not yet accepted them. The owner later accepted both packages against this same HEAD and said that acceptance did not authorise a commit. IMPL-005, IMPL-007, IMPL-008, IMPL-009, IMPL-010, and IMPL-011 were then implemented and accepted on top of that commit under the same limit. The approval register already said so for each of those packages: accepted HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`, implementation uncommitted.

Nothing in `.gitignore`, the index, or the skip-worktree flags hid those files. They are present in the working tree and absent from the index because `git add` and `git commit` were not run. The dirty tree is the audit trail of work the owner accepted and deliberately left uncommitted.

The three commits ahead of `origin/main` are the local IMPL-004 and IMPL-006 record that was committed and not pushed. Push was not authorised. They are the correct record of that earlier state. They are not a substitute for the later acceptances, which exist only as unstaged edits and untracked files.

## 3. Classification of untracked and modified files

### Untracked, and required for accepted packages

These files are in the directories the packages name. Each migration header names its package. The isolation harness loads every file in this list. None is ignored.

| Path | Package | Classification |
| --- | --- | --- |
| `database/migrations/0005_workflow.sql` | IMPL-005 | Accepted workflow migration |
| `database/policies/005_workflow_rls.sql` | IMPL-005 | Accepted workflow policies |
| `database/migrations/0006_grant_administration.sql` | IMPL-005 | Accepted grant-administration migration. Present on purpose. Loaded by the harness. Not an accidental omission from the working tree |
| `database/policies/006_grant_administration_rls.sql` | IMPL-005 | Accepted grant-administration policies. The comment-only edits in policies `002`, `003`, and `004` point at this file |
| `apps/server/src/modules/workflow/` | IMPL-005 | Accepted server function and its spec |
| `docs/implementation/BOMI-IMPL-005.md` and `BOMI-IMPL-005-ACCEPTANCE-REVIEW.md` | IMPL-005 | Accepted package record and review |
| `database/migrations/0007_finance.sql`, `database/policies/007_finance_rls.sql`, `apps/server/src/modules/finance/` | IMPL-007 | Accepted finance implementation |
| `docs/implementation/BOMI-IMPL-007.md` and `BOMI-IMPL-007-ACCEPTANCE-REVIEW.md` | IMPL-007 | Accepted package record and review |
| `database/migrations/0008_procurement_inventory_assets.sql`, `database/policies/008_procurement_inventory_assets_rls.sql`, `apps/server/src/modules/procurement/` | IMPL-008 | Accepted procurement, stock, and asset implementation |
| `docs/implementation/BOMI-IMPL-008.md` and `BOMI-IMPL-008-ACCEPTANCE-REVIEW.md` | IMPL-008 | Accepted package record and review |
| `database/migrations/0009_food_and_beverage.sql`, `database/policies/009_food_and_beverage_rls.sql`, `apps/server/src/modules/food-and-beverage/` | IMPL-009 | Accepted Food & Beverage implementation |
| `docs/implementation/BOMI-IMPL-009.md` and `BOMI-IMPL-009-ACCEPTANCE-REVIEW.md` | IMPL-009 | Accepted package record and review |
| `database/migrations/0010_reporting_assurance.sql`, `database/policies/010_reporting_assurance_rls.sql`, `apps/server/src/modules/reporting/` | IMPL-010 | Accepted reporting implementation |
| `docs/implementation/BOMI-IMPL-010.md` and `BOMI-IMPL-010-ACCEPTANCE-REVIEW.md` | IMPL-010 | Accepted package record and review |
| `database/migrations/0011_ai_intelligence.sql`, `database/policies/011_ai_intelligence_rls.sql`, `apps/server/src/modules/ai/` | IMPL-011 | Accepted AI implementation |
| `docs/implementation/BOMI-IMPL-011.md` and `BOMI-IMPL-011-ACCEPTANCE-REVIEW.md` | IMPL-011 | Accepted package record and review. The review file was untracked before this session. The owner-acceptance appendix was added in this session |

`0006_grant_administration.sql` was not left out of the repository by a failed add. It was created with IMPL-005, after HEAD, and the owner did not authorise a commit. The harness lists it between `0005_workflow.sql` and `0007_finance.sql`. Policies `002`, `003`, and `004` now say that grant insert and update policies are replaced by `006_grant_administration_rls.sql`. Those three edits are one-line comments. The accepted policy behaviour they point at is in the untracked policy file.

### Modified and unstaged, and required

| Path | What the unstaged diff is |
| --- | --- |
| `scripts/database/tenant-isolation.mjs` | About 2333 added lines. The harness now loads migrations `0005` through `0011` and policies `005` through `011`, clears `bomi.journal_post`, `bomi.stock_move`, `bomi.reporting_record`, and `bomi.ai_record` when it returns to the migration role, and records the passing cases for workflow, finance, stock, Food & Beverage, reporting, and AI. This is the accepted test trail. It is unstaged because it grew after HEAD |
| `database/prisma/schema.prisma` | Schema mirror through `0011_ai_intelligence.sql` |
| `database/policies/002_organisation_rls.sql`, `003_evidence_audit_rls.sql`, `004_workforce_rls.sql` | Comments that the grant policies moved to `006_grant_administration_rls.sql` |
| `docs/implementation/BOMI-IMPL-004-ACCEPTANCE-REVIEW.md`, `BOMI-IMPL-006-ACCEPTANCE-REVIEW.md` | Owner-acceptance appendices added after those reviews were committed. The committed review text still says the package was not accepted. The appendix is the later decision |
| `docs/implementation/BOMI-IMPL-004.md`, `BOMI-IMPL-004-HANDOVER.md`, `BOMI-IMPL-006.md`, `BOMI-IMPL-006-ACCEPTANCE-VERIFICATION-001.md`, `BOMI-IMPL-003.md` | Acceptance status and the authorised grant-administration follow-on. The IMPL-003 paragraph says the organisation model is unchanged |
| `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`, `CHANGELOG.md`, `README.md`, `docs/product/README.md`, `docs/architecture/system-context.md`, `docs/domains/industry-modules.md`, `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md` | Status of packages accepted after HEAD. This session added the IMPL-011 acceptance sentences to the registers, the changelog, the README files, the system context, and DEC-012 |

### Untracked, and not an implementation file

`zFunctional Specification and Future Engineering Instructions.txt` is 1505 lines at the repository root. Its own heading is “Product Vision, Functional Specification and Future Engineering Instructions”. Its status line is “Future Product Capability — Approved for Preservation, Not Yet Authorised for Implementation”. It describes a later AI business-creation and website capability. It is not a second copy of a tracked document. A search found no other file with that title. It is not named by `.gitignore`. It was not used as authority for IMPL-011. The leading `z` keeps it at the end of a directory listing. It is a preserved future specification, not a generated duplicate and not part of the accepted IMPL-005 through IMPL-011 implementation. It stays where it is until the owner says whether to file it and whether to track it.

### What was checked and not found

- No migration from `0001` through `0011` is missing from disk. `0001` through `0004` are tracked. `0005` through `0011` are untracked and present.
- Policies `001` through `011` are present. `001` through `004` are tracked. `005` through `011` are untracked.
- The isolation `sqlFiles` list names that same sequence, including `0006_grant_administration.sql` and `006_grant_administration_rls.sql`.
- No second copy of those migrations or policies was found in another directory.
- No accepted implementation file is wrongly ignored.
- The review bodies that still say “not accepted” or “Pending” are the reviews as written. Each accepted package has a later owner-acceptance appendix. Those pairs are the established record. They were not rewritten.
- Changelog lines that say a package “remains not accepted” are the entries from before that package’s acceptance line. The acceptance line follows them. They were left in place.

## 4. Corrections made

Documentation only. No migration, policy, server file, test, or harness file was edited. Nothing was staged, committed, pushed, reset, restored, deleted, moved, or renamed.

- `docs/implementation/BOMI-IMPL-011.md` now says the owner accepted the package on 1 December 2026, with all seven residuals remaining open.
- `docs/implementation/BOMI-IMPL-011-ACCEPTANCE-REVIEW.md` gained an owner-acceptance appendix. The review body, including the recommendation “Ready for owner acceptance with specified residual risks”, is unchanged.
- `docs/implementation/implementation-register.md` and `docs/implementation/approval-register.md` record that acceptance. IMPL-012 stays not started.
- The same decision is reflected in `CHANGELOG.md`, `README.md`, `docs/product/README.md`, `docs/architecture/system-context.md`, and DEC-012 in `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md`, so those current status sentences agree with the registers.
- This report was added.

No executable validation was re-run. The files changed in this session are Markdown. The migrations, policies, and isolation harness were compared on disk and left as they were.

## 5. Corrections requiring owner approval

A consistent Git history needs commits. This session does not make them.

The smallest safe commit, when the owner asks for one, is to add the accepted working tree and leave history as it is. That means:

- Do not reset, rebase, or amend `201e96f`, `6b22156`, or `1555b66`. Those three commits are the IMPL-004 and IMPL-006 record at the time they were made. Amending the tip would rewrite that record, and the tip was not created in this session.
- Do not push those three commits by themselves. A push of HEAD without the working tree would publish “IMPL-006 and IMPL-004 are implemented and not accepted” and would omit every accepted file from IMPL-005 through IMPL-011.
- Stage the modified tracked files and the untracked IMPL-005 through IMPL-011 files listed in section 3. Do not stage secrets. None of those paths is an env file.
- Leave `zFunctional Specification and Future Engineering Instructions.txt` unstaged unless the owner decides it is a project document to keep, and decides its directory. Moving it is a separate decision.
- One commit can hold the accumulated accepted work, because the owner asked for one acceptance at a time and withheld the commit each time. Splitting it into one commit per package is also safe and gives a clearer trail. Either choice needs an explicit request. Neither choice should use `git add -i` or `git add -p`.
- A push, including a push of a future commit, needs a separate request. The remote is `https://github.com/vince13/BOMI.git`.

Until that request, the safe state is the dirty tree. Deleting or restoring any of these files would drop accepted work.

## 6. Verification results

After the documentation edits:

- `git status --short --branch` still shows `main...origin/main [ahead 3]`, a dirty unstaged tree, and an empty index.
- HEAD is still `1555b6666cb272ddd830161b5da85fd61b8c9371`.
- Migrations `0001` through `0011` and policies `001` through `011` are on disk. The harness list matches that sequence.
- The IMPL-011 review recommendation line is still “Ready for owner acceptance with specified residual risks”. The appendix below it records acceptance.
- `pnpm db:validate`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm test:isolation` were not re-run. No SQL, policy, server, or test file changed in this reconciliation.

The working tree is consistent as a source tree: the accepted files are present, the harness loads them, and the status documents agree that IMPL-011 is accepted and IMPL-012 is not started. The working tree is not consistent as a Git snapshot. Accepted work from IMPL-005 onward is still outside the commits.

## 7. Final branch, HEAD and remote position

- Branch: `main`.
- HEAD: `1555b6666cb272ddd830161b5da85fd61b8c9371`.
- `origin/main`: `0ccbf69`. This branch is 3 commits ahead and 0 behind.
- Index: empty.
- Push: none.
- Deployment: none.

## 8. Remaining risks and outstanding work

- The accepted implementation can be lost by a checkout, restore, reset, or clean. Those commands were not used. They remain unsafe until this work is committed.
- A push of the current HEAD would publish an incomplete repository. The push is not authorised.
- The seven residuals remain open: the IMPL-002 session actor, the IMPL-006 evidence residual, the IMPL-007 posting flag, the IMPL-008 stock flag, the IMPL-009 movement-cause boundary, the IMPL-010 reporting flag, and the IMPL-011 `bomi.ai_record` boundary.
- Review bodies for the accepted packages still describe the pre-acceptance review. The owner-acceptance appendix is the decision. That split is intentional.
- `zFunctional Specification and Future Engineering Instructions.txt` is preserved and untracked. It is not authorised for implementation.
- IMPL-012 is not started. This report does not authorise it.
- Local Git identity is unset. A later commit needs a one-shot author and still needs an explicit owner request.

## 9. Owner authorisation to commit

On 1 December 2026 the owner said “I accept IMPL-011, proceed.” IMPL-011 acceptance was already recorded. That instruction authorises the commit of this accepted working tree. It does not authorise a push, a deployment, or IMPL-012.

The commit adds the modified tracked files and the untracked IMPL-005 through IMPL-011 files classified in section 3, including this report. It leaves `zFunctional Specification and Future Engineering Instructions.txt` untracked. It does not amend `201e96f`, `6b22156`, or `1555b66`.
