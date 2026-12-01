-- Row-level security for BOMI-IMPL-007.
-- A read requires finance.read at the row's node.
-- Accounts, invoices, payments, budgets, and commitments each require their own permission.
-- Journals are posted only by bomi.record_posted_journal. The request role cannot insert or update them.
-- A deferred constraint rejects an unbalanced posted journal for every role, including the migration role.
-- Finance grants use access.manage_grants at the same node. A tenant-root grant does not write a finance grant at a node.
-- No DELETE policies.

REVOKE ALL ON TABLE
  finance_ledger_accounts,
  finance_journals,
  finance_journal_lines,
  finance_invoices,
  finance_payments,
  finance_budgets,
  finance_commitments,
  finance_permission_grants
FROM PUBLIC;

GRANT SELECT, INSERT ON finance_ledger_accounts TO bomi_app;
GRANT SELECT ON finance_journals TO bomi_app;
GRANT SELECT ON finance_journal_lines TO bomi_app;
GRANT SELECT, INSERT ON finance_invoices TO bomi_app;
GRANT SELECT, INSERT ON finance_payments TO bomi_app;
GRANT SELECT, INSERT ON finance_budgets TO bomi_app;
GRANT SELECT, INSERT ON finance_commitments TO bomi_app;
GRANT SELECT, INSERT, UPDATE ON finance_permission_grants TO bomi_app;

ALTER TABLE finance_ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_ledger_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_journals FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_journal_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_invoices FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_payments FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_budgets FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_commitments FORCE ROW LEVEL SECURITY;
ALTER TABLE finance_permission_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_permission_grants FORCE ROW LEVEL SECURITY;

CREATE POLICY finance_ledger_accounts_select ON finance_ledger_accounts
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );
CREATE POLICY finance_ledger_accounts_insert ON finance_ledger_accounts
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.manage_accounts', scope_type, scope_id)
  );

CREATE POLICY finance_journals_select ON finance_journals
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );

CREATE POLICY finance_journal_lines_select ON finance_journal_lines
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );

CREATE POLICY finance_invoices_select ON finance_invoices
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );
CREATE POLICY finance_invoices_insert ON finance_invoices
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.record_invoice', scope_type, scope_id)
  );

CREATE POLICY finance_payments_select ON finance_payments
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );
CREATE POLICY finance_payments_insert ON finance_payments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.record_payment', scope_type, scope_id)
  );

CREATE POLICY finance_budgets_select ON finance_budgets
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );
CREATE POLICY finance_budgets_insert ON finance_budgets
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.record_budget', scope_type, scope_id)
  );

CREATE POLICY finance_commitments_select ON finance_commitments
  FOR SELECT TO bomi_app
  USING (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.read', scope_type, scope_id)
  );
CREATE POLICY finance_commitments_insert ON finance_commitments
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.current_actor_holds_finance_permission('finance.record_commitment', scope_type, scope_id)
  );

CREATE POLICY finance_permission_grants_select ON finance_permission_grants
  FOR SELECT TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id());
CREATE POLICY finance_permission_grants_insert ON finance_permission_grants
  FOR INSERT TO bomi_app
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
CREATE POLICY finance_permission_grants_update ON finance_permission_grants
  FOR UPDATE TO bomi_app
  USING (bomi.is_active_member(tenant_id) AND tenant_id = bomi.current_tenant_id())
  WITH CHECK (
    bomi.is_active_member(tenant_id)
    AND tenant_id = bomi.current_tenant_id()
    AND bomi.grant_write_allowed(scope_type, scope_id, actor_user_account_id, false)
  );
