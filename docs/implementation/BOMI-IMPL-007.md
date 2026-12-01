# BOMI-IMPL-007

Status: **ACCEPTED BY PROJECT OWNER**.

Acceptance date: 30 November 2026. The owner accepted the remediation and the verification in `BOMI-IMPL-007-ACCEPTANCE-REVIEW.md`. This acceptance does not commit, push, or provision anything. The same instruction separately authorised IMPL-008.

Name: Financial integrity and financial operations.

## Implementation record

The migration is `database/migrations/0007_finance.sql`. Policies are `database/policies/007_finance_rls.sql`.

This package is the one shared ledger. It does not create an industry ledger, a second set of accounts, procurement, inventory, assets, or a payments integration. Those remain IMPL-008 or later. DEC-010 is the rule that is built here: double-entry, an invoice is not a payment, and a budget, a commitment, and an actual stay distinct.

Catalogue permissions, each at one exact node: `finance.read`, `finance.manage_accounts`, `finance.post`, `finance.record_invoice`, `finance.record_payment`, `finance.record_budget`, and `finance.record_commitment`. One permission does not imply another. A node does not cover another node. Who may grant them is `access.manage_grants` at that same node, through `finance_permission_grants`. The session actor cannot grant themselves. A tenant-root grant does not write a finance grant at a node.

A ledger account has a type of asset, liability, equity, income, or expense. Opening an account does not post an actual.

An actual is a journal whose status is `posted`. `bomi.record_posted_journal` is the only request-role path. It checks `finance.post` at the named node, requires at least two lines, and requires the debit total to equal the credit total before it writes. Each line is only a debit or only a credit, and each account must be active at that same node. The request role cannot insert or update `finance_journals` or `finance_journal_lines` directly. Setting an internal posting flag does not give that role the privilege. A posted journal cannot be changed or deleted. `bomi.enforce_posted_journal_balance` is a deferred constraint. It rejects a posted journal whose debits and credits are not equal, including a journal written by the migration role.

An invoice is its own row. Recording it does not insert a payment and does not post a journal. A payment is its own row. It may name an invoice at the same node, and it does not change that invoice and does not post a journal. A budget is its own row. A commitment is its own row. Neither changes the other, and neither posts a journal. A later journal does not rewrite the budget. This package does not refuse a journal because it exceeds a budget. DEC-010 keeps the three records distinct. It does not say a budget is an enforcement gate.

`authority_limits.enforcement` remains `not_enforced`. A workflow decision is not required before a journal, an invoice, a payment, a budget, or a commitment. Approval stays in IMPL-005. A later package may add that gate. This package does not invent it.

An evidence id on a journal, an invoice, or a payment is a reference. It is not proof that bytes were stored.

A later module posts an actual by calling `bomi.record_posted_journal` for one organisational node. It does not get its own ledger table. The server functions `postFinanceJournal` and `recordFinanceInvoice` send no actor id. There is no HTTP route.

## Verification

The local run on 30 November 2026, after the journal-integrity correction, passed Prisma validation, `pnpm test` with 14 suites and 58 tests, typecheck, lint, and `pnpm test:isolation` on PostgreSQL 16.16, including session lifecycle. No test was skipped. Exit code 0.

The isolation run refused a journal without `finance.post`, refused an account without `finance.manage_accounts`, refused a self-granted finance permission, refused an unbalanced journal, posted a journal whose debits and credits were both 100, kept an invoice from creating a payment or a journal, kept a payment from changing the invoice or posting a journal, kept a budget and a commitment apart from each other and from the journal, posted a second journal without rewriting the budget of 10, refused a post at another business, refused a change to a posted journal, refused a direct invoice-scope read, recorded the journal audit actor as the session, left authority limits `not_enforced`, hid the journal from a member without `finance.read`, and showed Tenant B no journals. It also refused a direct journal insert by the request role, including after the posting flag was set, and refused a direct journal insert, update, delete, line delete, and invoice insert by the migration role. An unbalanced journal written by the migration role with the posting flag set was refused with `a journal must balance`.

## Boundaries that remain

The IMPL-002 session-actor exception remains.

`bomi.finance_invoice_scope` and `bomi.finance_account_is_in_scope` run only from a trigger. A direct call is rejected.

Ordinary SQL from the migration role cannot insert, change, or delete a finance journal, its lines, or another finance document. The balance constraint also rejects an unbalanced posted journal when the internal posting flag is set. The request role has no insert privilege on the journal tables, so that flag does not give it a write path. Evidence originals still have their separate migration-role residual. This correction does not change that evidence rule and does not close the IMPL-002 exception.

No live route, bucket, or production database was created.

## Acceptance

The owner accepted this package on 30 November 2026. The review that preceded acceptance stays in `BOMI-IMPL-007-ACCEPTANCE-REVIEW.md`.

Conditions carried forward:

1. The IMPL-002 session-actor exception remains open.
2. The IMPL-006 evidence migration-role insert residual remains open.
3. A deliberate database-owner operation can set the internal posting flag and insert a balanced journal in the same transaction. That is a privileged owner operation, not a finance permission. The balance constraint still prevents an unbalanced journal from committing.

Acceptance does not commit this record. IMPL-008 is a separate package.
