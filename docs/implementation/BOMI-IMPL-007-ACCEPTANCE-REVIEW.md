# BOMI-IMPL-007 acceptance review

Date: 30 November 2026. Status: **review only. The owner accepted the package afterwards. This review text is unchanged.**

Reviewed the working tree on `main` at HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`, including the uncommitted IMPL-007 ledger and the uncommitted IMPL-005 implementation and acceptance records that share this tree. The approved scope is `docs/implementation/BOMI-IMPL-007.md` and DEC-010. This review does not accept the package.

## Repository

Branch `main`. HEAD `1555b6666cb272ddd830161b5da85fd61b8c9371`. `origin/main` is `0ccbf695475f446ef5302f502b4a086612ede802`. Local `main` is 3 commits ahead. Nothing was pushed. The worktree is dirty. Nothing was discarded, reset, or stashed. No production system was contacted.

IMPL-007 files:

- `database/migrations/0007_finance.sql`
- `database/policies/007_finance_rls.sql`
- `apps/server/src/modules/finance/application/post-finance-journal.ts`
- `apps/server/src/modules/finance/application/post-finance-journal.spec.ts`
- `docs/implementation/BOMI-IMPL-007.md`

IMPL-007 also extends the uncommitted IMPL-005 function `bomi.enforce_grant_administration` in `database/migrations/0006_grant_administration.sql` so `finance_permission_grants` uses the same administration branch. That is one added table name. The IMPL-005 acceptance record was not rewritten. `database/prisma/schema.prisma` and `scripts/database/tenant-isolation.mjs` contain the IMPL-005 models and tests plus the IMPL-007 models and tests. Shared status lines in `README.md`, `CHANGELOG.md`, `docs/product/README.md`, `docs/architecture/system-context.md`, `docs/implementation/implementation-register.md`, `docs/implementation/approval-register.md`, and `docs/project-history/BOMI_MASTER_DECISION_REGISTER.md` now say IMPL-005 is accepted and IMPL-007 is implemented and not accepted.

Uncommitted IMPL-005 work remains beside this package: `0005_workflow.sql`, `0006_grant_administration.sql`, `005_workflow_rls.sql`, `006_grant_administration_rls.sql`, `apps/server/src/modules/workflow/`, `BOMI-IMPL-005.md`, and `BOMI-IMPL-005-ACCEPTANCE-REVIEW.md`. Accepted IMPL-006 and IMPL-004 records remain in place.

`app.module.ts` still registers only `HealthController`.

## Posted journal

`bomi.record_posted_journal` takes a scope, a currency, and the lines. It has no actor argument. It posts only when the session actor is an active member and holds `finance.post` at that exact scope, the scope belongs to the current tenant, there are at least two lines, every line is only a debit or only a credit, every account is active at that same node, and the debit total equals the credit total. The owner stored on the journal is `bomi.current_user_account_id()`.

The request role `bomi_app` has `SELECT` on `finance_journals` and `finance_journal_lines`, and no `INSERT`, `UPDATE`, or `DELETE`. A direct insert by that role is also rejected by `bomi.enforce_finance_write`. `UPDATE` and `DELETE` on those tables raise `a posted journal cannot be changed` or `a finance record cannot be removed` before the role check, so a posted journal stays immutable even for the migration role.

Isolation, as `bomi_app`: posting before a `finance.post` grant returned `42501`; an unbalanced journal of 100 against 40 was refused with `a journal must balance`; a balanced journal stored debits 100 and credits 100; a second balanced journal brought posted debits to 200; an update of the posted journal returned `42501`; a post aimed at another business returned `42501`.

The migration role, which owns the tables, could insert a posted journal without a balance check because `bomi.enforce_finance_write` skipped that check whenever `current_user` was not `bomi_app`. That exception is corrected by the remediation section below. The request role has no insert privilege on the journal tables.

## Independent records

The migration inserts no invoice from a journal, no payment from an invoice, no journal from a payment, and no journal from a budget or a commitment. A payment may store an invoice id. The payment trigger reads that invoice's scope and refuses a different node. It does not update the invoice. A budget and a commitment check that the account is active at the same node. They do not change each other and they do not change a journal. Nothing in this package compares a journal with a budget or refuses a journal that exceeds a budget.

Isolation showed an invoice left the payment count and the journal count unchanged, a payment left the invoice amount at 80 and the journal count unchanged, a budget created no commitment and no journal, a commitment left the budget at 10 and the journal count unchanged, and a later journal left that budget at 10.

There is no second ledger table and no industry ledger. Procurement, inventory, assets, and a payments integration are not in this migration.

## Permissions and grants

`bomi.current_actor_holds_finance_permission` matches the session actor, the current tenant, the named code, and the same `scope_type` and `scope_id`. A parent, sibling, or child id does not match. One finance permission does not satisfy another. `finance.read` is required to select journals, lines, accounts, invoices, payments, budgets, and commitments. Isolation hid the posted journal from a member who did not hold `finance.read`, and Tenant B's journal count was 0.

Finance grants are rows in `finance_permission_grants`. Insert and update policies call `bomi.grant_write_allowed` with root appointment disabled, so `access.manage_grants` must be held at that same node. A tenant-root grant does not write a finance grant at a node. The subject must differ from the session actor. Isolation refused a self-grant of `finance.post` with `42501`. The shared administration cases in the same run still refused a business administrator at a child location, another business, a sibling branch, and tenant root. Those cases exercise `grant_write_allowed`, which the finance policies call. The finance-specific post case is the other business. There is no separate finance post at a child location or a sibling branch in the script. The predicate that would refuse those posts is the exact scope comparison above.

A revoked finance grant cannot be widened or restored, by `bomi.reject_invalid_finance_permission`.

## Workflow and authority limits

`0007_finance.sql` does not read or write workflow tables, and it does not require a workflow decision before a journal, invoice, payment, budget, or commitment. That matches the approved IMPL-007 scope. The existing workflow triggers are unchanged. The same isolation run still refused self-approval, a direct task read, and a direct task change, and it still left an escalated task undecided.

`authority_limits` is not altered. The column check remains `not_enforced`. After the finance cases, every stored `enforcement` value was still `not_enforced`. The implementation record says the same. No comment or function in this package says a stored limit is enforced.

## Session, audit, and routes

Document inserts by `bomi_app` overwrite `tenant_id` and `owner_user_account_id` from the session. The journal function does the same. `postFinanceJournal` and `recordFinanceInvoice` send the scope and the amounts. Their SQL does not contain an actor id or `owner_user_account_id`. The unit tests assert that. The journal audit row's actor was the session actor.

Evidence immutability is unchanged. The same isolation run still refused a checksum rewrite, an annotation rewrite, and an annotation delete. An evidence id on a journal, invoice, or payment is a nullable uuid with no foreign key and no byte check.

The only controller registered by the server is `HealthController`. There is no finance route. No bucket, live Supabase project, or production database was created. The IMPL-002 session-actor exception remains: a credential that can assume `bomi_app` can still set the actor the trigger reads. This package does not close that exception.

## Verification

Commands were run from `/Users/newgen/Desktop/BOMI` on 30 November 2026, with `.toolchain/bin` on `PATH`.

| Command | Result | Exit |
| --- | --- | --- |
| `pnpm db:validate` | Prisma schema valid | 0 |
| `pnpm test` | 14 suites, 58 tests, 58 passed | 0 |
| `pnpm typecheck` | Workspace typecheck passed, including a second Prisma validation | 0 |
| `pnpm lint` | ESLint finished with no findings | 0 |
| `pnpm test:isolation` | PostgreSQL 16.16, session lifecycle passed, `tenant isolation: passed` | 0 |

No test was skipped. The Jest runner reported 58 passed of 58 total.

Host port 54329 was refused. The isolation script ran the Node harness in a container on the database network and rebuilt the disposable database `bomi_isolation` from the reviewed SQL.

These commands were run again after the migration-role correction. Prisma validation, the 14 suites and 58 tests, typecheck, and lint exited 0. Isolation on PostgreSQL 16.16 exited 0, including session lifecycle. That isolation run also refused direct journal writes by the request role and by the migration role, and refused an unbalanced journal from the migration role with `a journal must balance`. No test was skipped.

## Differences and residuals

1. The migration-role journal bypass recorded above was corrected on 30 November 2026. The correction is in the remediation section. Ordinary migration-role SQL can no longer insert, change, or delete a finance journal or another finance document. An unbalanced journal is rejected by `bomi.enforce_posted_journal_balance` even when the internal posting flag is set.
2. A missing currency or a non-array payload raises `a journal must balance`. The write does not happen. Severity: low. The message is broader than the equality check.
3. Child-location and sibling-branch finance posts are not separate isolation cases. The exact-scope predicate and the shared grant-administration cases cover that rule. Severity: none. This is coverage, not a second grant path.
4. The IMPL-002 session-actor exception remains. This correction does not close it. The evidence migration-role insert residual remains in IMPL-006 and was not part of this change.

A database owner can still set the internal posting flag and insert a new balanced journal during that same transaction. That flag is not a finance permission, the request role has no insert privilege to use it, and the balance constraint still rejects an unbalanced set. A posted journal still cannot be updated or deleted. Disabling triggers is a superuser maintenance action that also disables audit triggers. It is not an application finance path.

## Remediation of the migration-role exception

The original exception was that the migration role, which owns the finance tables, could insert a posted journal whose debits and credits did not match, and could insert other finance rows without a finance grant.

Root cause: `bomi.record_posted_journal` checked the balance and `finance.post`, but `bomi.enforce_finance_write` returned the new journal row without that check whenever `current_user` was not `bomi_app`. Table ownership bypasses grants, so the migration role's `INSERT` reached that branch. There was no constraint that the posted lines were equal.

Corrective change, in `database/migrations/0007_finance.sql`:

- `bomi.enforce_posted_journal_balance` is a deferred constraint trigger on `finance_journals`. A posted journal with fewer than two lines, or with unequal debit and credit totals, cannot commit. The trigger runs for the migration role as well as the request role.
- Journal and line inserts are refused unless `bomi.record_posted_journal` has set the transaction-local posting flag after its own checks. The request role still has no `INSERT`, `UPDATE`, or `DELETE` on those tables.
- A line insert must belong to the transaction stored on the journal in `posting_transaction`. A later transaction cannot add lines. `UPDATE` and `DELETE` of a posted journal or its lines are refused for every role.
- Inserts of accounts, invoices, payments, budgets, and commitments are refused when `current_user` is not `bomi_app`. The request-role permission checks are unchanged. `finance.post` and `access.manage_grants` were not weakened.

The isolation run after this change refused the migration role's direct journal insert, update, delete, line delete, and invoice insert. It refused the request role's direct journal insert, including after the posting flag was set. It refused an unbalanced journal inserted by the migration role with that flag set, with `a journal must balance`. The approved request-role post, the separate invoice, payment, budget, and commitment cases, the self-grant refusal, and the cross-tenant journal count remained in the same run.

## Outstanding owner decisions

None inside the approved IMPL-007 scope. The inherited IMPL-002 session-actor exception stays open. The finance migration-role write exception is closed. The evidence migration-role insert residual stays in IMPL-006.

## Acceptance recommendation

IMPL-007 is ready for the owner's acceptance decision.

The shared ledger matches DEC-010 and `BOMI-IMPL-007.md`: one posted journal is the actual, an invoice is not a payment, and a budget, a commitment, and that actual stay distinct. Exact-node finance permissions go through `access.manage_grants`. A posted journal must balance on every write path that this database enforces, including the migration role. Authority limits stay `not_enforced`. The full suite passed on this tree after the correction. This review does not mark the package accepted.

Nothing in this review was committed or pushed. No live infrastructure was provisioned and no production SQL was run.

## Owner acceptance

| Record | Value |
| --- | --- |
| Status | ACCEPTED BY PROJECT OWNER |
| Acceptance date | 30 November 2026 |
| Basis | This review, including the migration-role journal-integrity remediation |
| Repository HEAD | `1555b6666cb272ddd830161b5da85fd61b8c9371` |

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. A deliberate database-owner operation can set the internal posting flag and insert a balanced journal in the same transaction. This is a privileged owner operation, not a finance permission. The balance constraint still prevents an unbalanced journal from committing.

Acceptance applies to the reviewed implementation and this working tree. It does not commit this record, push it, or authorise a later package by itself. The owner separately authorised IMPL-008.
