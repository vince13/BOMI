-- BOMI-IMPL-007 shared ledger.
-- One ledger. An invoice is not a payment. A budget, a commitment, and an actual stay distinct.
-- An actual is a posted journal. This file does not create an industry ledger, procurement, or inventory.
-- authority_limits.enforcement stays not_enforced. This file does not change that column.
-- A later module posts an actual by calling bomi.record_posted_journal at one organisational node.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  ('11111111-1111-4111-8111-111111111122', 'finance.read', 'Read finance', 'shared', 'Read the ledger, journals, invoices, payments, budgets, and commitments at one organisational node.'),
  ('11111111-1111-4111-8111-111111111123', 'finance.manage_accounts', 'Manage ledger accounts', 'shared', 'Open a ledger account at one organisational node. An account is not an actual.'),
  ('11111111-1111-4111-8111-111111111124', 'finance.post', 'Post a journal', 'shared', 'Post one balanced double-entry journal at one organisational node. That journal is the actual.'),
  ('11111111-1111-4111-8111-111111111125', 'finance.record_invoice', 'Record an invoice', 'shared', 'Record an invoice at one organisational node. An invoice is not a payment and is not an actual.'),
  ('11111111-1111-4111-8111-111111111126', 'finance.record_payment', 'Record a payment', 'shared', 'Record a payment at one organisational node. A payment is not an invoice and is not an actual.'),
  ('11111111-1111-4111-8111-111111111127', 'finance.record_budget', 'Record a budget', 'shared', 'Record a budget at one organisational node. A budget is not a commitment and is not an actual.'),
  ('11111111-1111-4111-8111-111111111128', 'finance.record_commitment', 'Record a commitment', 'shared', 'Record a commitment at one organisational node. A commitment is not a budget and is not an actual.');

CREATE TABLE finance_ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  account_type text NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'income', 'expense')),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'archived')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, code)
);

COMMENT ON TABLE finance_ledger_accounts IS
  'One ledger account at one organisational node. Opening an account does not post an actual.';

CREATE TABLE finance_journals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  status text NOT NULL CHECK (status = 'posted'),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  evidence_object_id uuid,
  posting_transaction bigint NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE finance_journals IS
  'A posted journal is the actual. It is not an invoice, a payment, a budget, or a commitment. evidence_object_id is a reference, not proof of stored bytes.';

COMMENT ON COLUMN finance_journals.posting_transaction IS
  'Identifies the transaction that posted the journal. A later line write must belong to that same transaction. It is not a finance permission.';

CREATE TABLE finance_journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  journal_id uuid NOT NULL,
  account_id uuid NOT NULL,
  debit_amount numeric(20, 4) NOT NULL,
  credit_amount numeric(20, 4) NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (debit_amount >= 0 AND credit_amount >= 0),
  CHECK (
    (debit_amount > 0 AND credit_amount = 0)
    OR (credit_amount > 0 AND debit_amount = 0)
  ),
  FOREIGN KEY (tenant_id, journal_id) REFERENCES finance_journals (tenant_id, id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES finance_ledger_accounts (tenant_id, id)
);

COMMENT ON TABLE finance_journal_lines IS
  'One side of a posted journal. Debits and credits of the journal are equal. A line is not a budget or a commitment.';

CREATE TABLE finance_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  evidence_object_id uuid,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE finance_invoices IS
  'An invoice is a claim. It is not a payment, and recording it does not post an actual. evidence_object_id is a reference, not proof of stored bytes.';

CREATE TABLE finance_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  invoice_id uuid,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  evidence_object_id uuid,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES finance_invoices (tenant_id, id)
);

COMMENT ON TABLE finance_payments IS
  'A payment is its own record. It does not change the invoice and it does not post an actual. evidence_object_id is a reference, not proof of stored bytes.';

CREATE TABLE finance_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  account_id uuid NOT NULL,
  amount numeric(20, 4) NOT NULL CHECK (amount >= 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  period_start date NOT NULL,
  period_end date NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start),
  FOREIGN KEY (tenant_id, account_id) REFERENCES finance_ledger_accounts (tenant_id, id)
);

COMMENT ON TABLE finance_budgets IS
  'A budget is not a commitment and is not an actual. Recording it does not post a journal and does not block a later journal.';

CREATE TABLE finance_commitments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  account_id uuid NOT NULL,
  amount numeric(20, 4) NOT NULL CHECK (amount > 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, account_id) REFERENCES finance_ledger_accounts (tenant_id, id)
);

COMMENT ON TABLE finance_commitments IS
  'A commitment is not a budget and is not an actual. Recording it does not change the budget and does not post a journal.';

CREATE TABLE finance_permission_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  actor_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  permission_id uuid NOT NULL REFERENCES permissions (id),
  scope_type text NOT NULL CHECK (scope_type IN ('legal_entity', 'business', 'brand', 'branch', 'location')),
  scope_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  owner_user_account_id uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE finance_permission_grants IS
  'One finance permission for one actor at one exact node. A node does not cover its children. Administration uses access.manage_grants.';

CREATE UNIQUE INDEX finance_permission_grants_one_active
  ON finance_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id)
  WHERE status = 'active';

CREATE INDEX finance_ledger_accounts_tenant_idx ON finance_ledger_accounts (tenant_id, scope_id);
CREATE INDEX finance_journals_tenant_idx ON finance_journals (tenant_id, scope_id);
CREATE INDEX finance_journal_lines_tenant_idx ON finance_journal_lines (tenant_id, journal_id);
CREATE INDEX finance_invoices_tenant_idx ON finance_invoices (tenant_id, scope_id);
CREATE INDEX finance_payments_tenant_idx ON finance_payments (tenant_id, scope_id);
CREATE INDEX finance_budgets_tenant_idx ON finance_budgets (tenant_id, scope_id);
CREATE INDEX finance_commitments_tenant_idx ON finance_commitments (tenant_id, scope_id);
CREATE INDEX finance_permission_grants_tenant_idx ON finance_permission_grants (tenant_id, actor_user_account_id);

CREATE OR REPLACE FUNCTION bomi.current_actor_holds_finance_permission(
  permission_code text,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.finance_permission_grants AS access_grant
    JOIN public.permissions AS permission ON permission.id = access_grant.permission_id
    WHERE access_grant.tenant_id = bomi.current_tenant_id()
      AND access_grant.actor_user_account_id = bomi.current_user_account_id()
      AND permission.code = current_actor_holds_finance_permission.permission_code
      AND access_grant.scope_type = current_actor_holds_finance_permission.scope_type
      AND access_grant.scope_id IS NOT DISTINCT FROM current_actor_holds_finance_permission.scope_id
      AND access_grant.status = 'active'
  )
$$;

COMMENT ON FUNCTION bomi.current_actor_holds_finance_permission(text, text, uuid) IS
  'True only for the session actor, the named finance permission, and the same node. A parent node does not cover a child. One permission does not imply another.';

CREATE OR REPLACE FUNCTION bomi.finance_invoice_scope(invoice_id uuid)
RETURNS TABLE (scope_type text, scope_id uuid)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'finance invoice scope is read by the payment trigger' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT invoice.scope_type, invoice.scope_id
  FROM public.finance_invoices AS invoice
  WHERE invoice.tenant_id = bomi.current_tenant_id()
    AND invoice.id = finance_invoice_scope.invoice_id;
END
$$;

CREATE OR REPLACE FUNCTION bomi.finance_account_is_in_scope(
  account_id uuid,
  scope_type text,
  scope_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a ledger account is read by the finance trigger' USING ERRCODE = '42501';
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM public.finance_ledger_accounts AS ledger_account
    WHERE ledger_account.tenant_id = bomi.current_tenant_id()
      AND ledger_account.id = finance_account_is_in_scope.account_id
      AND ledger_account.scope_type = finance_account_is_in_scope.scope_type
      AND ledger_account.scope_id = finance_account_is_in_scope.scope_id
      AND ledger_account.status = 'active'
  );
END
$$;

CREATE OR REPLACE FUNCTION bomi.record_posted_journal(
  target_scope_type text,
  target_scope_id uuid,
  target_currency text,
  lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  line jsonb;
  account_id uuid;
  debit numeric(20, 4);
  credit numeric(20, 4);
  debit_total numeric(20, 4) := 0;
  credit_total numeric(20, 4) := 0;
  line_count integer := 0;
  journal_id uuid;
BEGIN
  IF bomi.current_user_account_id() IS NULL
     OR NOT bomi.account_is_active_member(bomi.current_tenant_id(), bomi.current_user_account_id())
     OR NOT bomi.current_actor_holds_finance_permission('finance.post', target_scope_type, target_scope_id)
     OR NOT bomi.organisation_scope_exists(bomi.current_tenant_id(), target_scope_type, target_scope_id)
  THEN
    RAISE EXCEPTION 'finance access is not granted' USING ERRCODE = '42501';
  END IF;
  IF target_currency IS NULL OR target_currency !~ '^[A-Z]{3}$' OR jsonb_typeof(lines) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'a journal must balance' USING ERRCODE = '23514';
  END IF;

  FOR line IN SELECT element.value FROM jsonb_array_elements(lines) AS element(value)
  LOOP
    account_id := (line ->> 'account_id')::uuid;
    debit := (line ->> 'debit')::numeric(20, 4);
    credit := (line ->> 'credit')::numeric(20, 4);
    IF debit IS NULL OR credit IS NULL
       OR NOT ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
    THEN
      RAISE EXCEPTION 'a journal line must be a debit or a credit' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1
      FROM public.finance_ledger_accounts AS ledger_account
      WHERE ledger_account.id = account_id
        AND ledger_account.tenant_id = bomi.current_tenant_id()
        AND ledger_account.scope_type = target_scope_type
        AND ledger_account.scope_id = target_scope_id
        AND ledger_account.status = 'active'
    ) THEN
      RAISE EXCEPTION 'ledger account is not at this node' USING ERRCODE = '23514';
    END IF;
    debit_total := debit_total + debit;
    credit_total := credit_total + credit;
    line_count := line_count + 1;
  END LOOP;

  IF line_count < 2 OR debit_total <> credit_total OR debit_total <= 0 THEN
    RAISE EXCEPTION 'a journal must balance' USING ERRCODE = '23514';
  END IF;

  -- The posting flag lets this function write the rows. It is not a permission.
  -- The deferred balance constraint checks the committed journal again.
  PERFORM pg_catalog.set_config('bomi.journal_post', 'open', true);
  INSERT INTO public.finance_journals (
    tenant_id, status, currency_code, scope_type, scope_id, posting_transaction, owner_user_account_id
  ) VALUES (
    bomi.current_tenant_id(),
    'posted',
    target_currency,
    target_scope_type,
    target_scope_id,
    pg_catalog.txid_current(),
    bomi.current_user_account_id()
  ) RETURNING id INTO journal_id;

  PERFORM pg_catalog.set_config('bomi.journal_post', journal_id::text, true);
  FOR line IN SELECT element.value FROM jsonb_array_elements(lines) AS element(value)
  LOOP
    INSERT INTO public.finance_journal_lines (
      tenant_id, journal_id, account_id, debit_amount, credit_amount, scope_type, scope_id, owner_user_account_id
    ) VALUES (
      bomi.current_tenant_id(),
      journal_id,
      (line ->> 'account_id')::uuid,
      (line ->> 'debit')::numeric(20, 4),
      (line ->> 'credit')::numeric(20, 4),
      target_scope_type,
      target_scope_id,
      bomi.current_user_account_id()
    );
  END LOOP;
  PERFORM pg_catalog.set_config('bomi.journal_post', '', true);
  RETURN journal_id;
END
$$;

COMMENT ON FUNCTION bomi.record_posted_journal(text, uuid, text, jsonb) IS
  'Posts one balanced journal for the session actor at one node. A later module uses this function. It does not create a second ledger, an invoice, a payment, a budget, or a commitment.';

CREATE OR REPLACE FUNCTION bomi.reject_invalid_finance_permission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  permission_code text;
BEGIN
  SELECT permission.code INTO permission_code
  FROM public.permissions AS permission
  WHERE permission.id = NEW.permission_id;
  IF permission_code NOT IN (
    'finance.read',
    'finance.manage_accounts',
    'finance.post',
    'finance.record_invoice',
    'finance.record_payment',
    'finance.record_budget',
    'finance.record_commitment'
  ) THEN
    RAISE EXCEPTION 'permission is outside finance access' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.actor_user_account_id IS DISTINCT FROM OLD.actor_user_account_id
       OR NEW.permission_id IS DISTINCT FROM OLD.permission_id
       OR NEW.scope_type IS DISTINCT FROM OLD.scope_type
       OR NEW.scope_id IS DISTINCT FROM OLD.scope_id
       OR NEW.owner_user_account_id IS DISTINCT FROM OLD.owner_user_account_id
       OR (OLD.status = 'revoked' AND NEW.status IS DISTINCT FROM 'revoked')
    THEN
      RAISE EXCEPTION 'a finance permission grant cannot be widened' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION bomi.enforce_finance_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  invoice_scope_type text;
  invoice_scope_id uuid;
  required_permission text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'a finance record cannot be removed' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'finance_journals' OR TG_TABLE_NAME = 'finance_journal_lines' THEN
    IF TG_OP = 'UPDATE' THEN
      RAISE EXCEPTION 'a posted journal cannot be changed' USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME = 'finance_journals'
       AND pg_catalog.current_setting('bomi.journal_post', true) IS DISTINCT FROM 'open'
    THEN
      RAISE EXCEPTION 'a journal is posted through the ledger function' USING ERRCODE = '42501';
    END IF;
    IF TG_TABLE_NAME = 'finance_journal_lines' THEN
      IF pg_catalog.current_setting('bomi.journal_post', true) IS DISTINCT FROM NEW.journal_id::text THEN
        RAISE EXCEPTION 'a journal is posted through the ledger function' USING ERRCODE = '42501';
      END IF;
      IF NOT EXISTS (
        SELECT 1
        FROM public.finance_journals AS journal
        WHERE journal.tenant_id = NEW.tenant_id
          AND journal.id = NEW.journal_id
          AND journal.posting_transaction = pg_catalog.txid_current()
      ) THEN
        RAISE EXCEPTION 'a posted journal cannot be changed' USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a finance record cannot be changed' USING ERRCODE = '42501';
  END IF;

  IF current_user <> 'bomi_app' THEN
    RAISE EXCEPTION 'finance access is not granted' USING ERRCODE = '42501';
  END IF;

  NEW.tenant_id := bomi.current_tenant_id();
  NEW.owner_user_account_id := bomi.current_user_account_id();
  IF NEW.tenant_id IS NULL OR NEW.owner_user_account_id IS NULL THEN
    RAISE EXCEPTION 'finance access is not granted' USING ERRCODE = '42501';
  END IF;
  IF NOT bomi.organisation_scope_exists(NEW.tenant_id, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'finance access is not granted' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'finance_ledger_accounts' THEN
    required_permission := 'finance.manage_accounts';
  ELSIF TG_TABLE_NAME = 'finance_invoices' THEN
    required_permission := 'finance.record_invoice';
  ELSIF TG_TABLE_NAME = 'finance_payments' THEN
    required_permission := 'finance.record_payment';
  ELSIF TG_TABLE_NAME = 'finance_budgets' THEN
    required_permission := 'finance.record_budget';
  ELSIF TG_TABLE_NAME = 'finance_commitments' THEN
    required_permission := 'finance.record_commitment';
  ELSE
    RAISE EXCEPTION 'finance record is not recognised' USING ERRCODE = '23514';
  END IF;
  IF NOT bomi.current_actor_holds_finance_permission(required_permission, NEW.scope_type, NEW.scope_id) THEN
    RAISE EXCEPTION 'finance access is not granted' USING ERRCODE = '42501';
  END IF;

  IF TG_TABLE_NAME = 'finance_payments' THEN
    IF NEW.invoice_id IS NOT NULL THEN
      SELECT invoice.scope_type, invoice.scope_id
      INTO invoice_scope_type, invoice_scope_id
      FROM bomi.finance_invoice_scope(NEW.invoice_id) AS invoice;
      IF invoice_scope_type IS NULL
         OR invoice_scope_type IS DISTINCT FROM NEW.scope_type
         OR invoice_scope_id IS DISTINCT FROM NEW.scope_id
      THEN
        RAISE EXCEPTION 'the invoice is not at this node' USING ERRCODE = '23514';
      END IF;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'finance_budgets' THEN
    IF NOT bomi.finance_account_is_in_scope(NEW.account_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ledger account is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'finance_commitments' THEN
    IF NOT bomi.finance_account_is_in_scope(NEW.account_id, NEW.scope_type, NEW.scope_id) THEN
      RAISE EXCEPTION 'ledger account is not at this node' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION bomi.current_actor_holds_finance_permission(text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.finance_invoice_scope(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.finance_account_is_in_scope(uuid, text, uuid) FROM PUBLIC;
CREATE OR REPLACE FUNCTION bomi.enforce_posted_journal_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  debit_total numeric(20, 4);
  credit_total numeric(20, 4);
  line_count integer;
BEGIN
  IF pg_catalog.pg_trigger_depth() < 1 THEN
    RAISE EXCEPTION 'a posted journal is checked by its constraint' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(sum(line.debit_amount), 0), COALESCE(sum(line.credit_amount), 0), COUNT(*)
  INTO debit_total, credit_total, line_count
  FROM public.finance_journal_lines AS line
  WHERE line.tenant_id = NEW.tenant_id
    AND line.journal_id = NEW.id;
  IF line_count < 2 OR debit_total <> credit_total OR debit_total <= 0 THEN
    RAISE EXCEPTION 'a journal must balance' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

REVOKE ALL ON FUNCTION bomi.record_posted_journal(text, uuid, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_posted_journal_balance() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.reject_invalid_finance_permission() FROM PUBLIC;
REVOKE ALL ON FUNCTION bomi.enforce_finance_write() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_finance_permission(text, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.finance_invoice_scope(uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.finance_account_is_in_scope(uuid, text, uuid) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.record_posted_journal(text, uuid, text, jsonb) TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_posted_journal_balance() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.reject_invalid_finance_permission() TO bomi_app;
GRANT EXECUTE ON FUNCTION bomi.enforce_finance_write() TO bomi_app;

CREATE TRIGGER finance_ledger_accounts_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_ledger_accounts_owner BEFORE INSERT ON finance_ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_ledger_accounts_scope BEFORE INSERT ON finance_ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_ledger_accounts_audit AFTER INSERT OR UPDATE ON finance_ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_journals_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_journals
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_journals_owner BEFORE INSERT ON finance_journals
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_journals_scope BEFORE INSERT ON finance_journals
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_journals_audit AFTER INSERT OR UPDATE ON finance_journals
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
CREATE CONSTRAINT TRIGGER finance_journals_must_balance
  AFTER INSERT ON finance_journals
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION bomi.enforce_posted_journal_balance();

CREATE TRIGGER finance_journal_lines_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_journal_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_journal_lines_owner BEFORE INSERT ON finance_journal_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_journal_lines_scope BEFORE INSERT ON finance_journal_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_journal_lines_audit AFTER INSERT OR UPDATE ON finance_journal_lines
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_invoices_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_invoices
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_invoices_owner BEFORE INSERT ON finance_invoices
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_invoices_scope BEFORE INSERT ON finance_invoices
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_invoices_audit AFTER INSERT OR UPDATE ON finance_invoices
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_payments_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_payments
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_payments_owner BEFORE INSERT ON finance_payments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_payments_scope BEFORE INSERT ON finance_payments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_payments_audit AFTER INSERT OR UPDATE ON finance_payments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_budgets_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_budgets_owner BEFORE INSERT ON finance_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_budgets_scope BEFORE INSERT ON finance_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_budgets_audit AFTER INSERT OR UPDATE ON finance_budgets
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_commitments_enforce BEFORE INSERT OR UPDATE OR DELETE ON finance_commitments
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_finance_write();
CREATE TRIGGER finance_commitments_owner BEFORE INSERT ON finance_commitments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_commitments_scope BEFORE INSERT ON finance_commitments
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_commitments_audit AFTER INSERT OR UPDATE ON finance_commitments
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

CREATE TRIGGER finance_permission_grants_administer BEFORE INSERT OR UPDATE ON finance_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_grant_administration();
CREATE TRIGGER finance_permission_grants_owner BEFORE INSERT OR UPDATE ON finance_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_inactive_owner();
CREATE TRIGGER finance_permission_grants_scope BEFORE INSERT OR UPDATE ON finance_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_unknown_organisation_scope();
CREATE TRIGGER finance_permission_grants_permission BEFORE INSERT OR UPDATE ON finance_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.reject_invalid_finance_permission();
CREATE TRIGGER finance_permission_grants_audit AFTER INSERT OR UPDATE ON finance_permission_grants
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();
