-- BOMI daily expense follow-up. Additive; prepared for review, not applied to hosted here.
-- One daily expense form per person per purchase day, including past catch-up days.
-- Reusable vendor directory for form-level or line-level vendor selection.

CREATE TABLE expense_vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  name text NOT NULL CHECK (pg_catalog.length(pg_catalog.btrim(name)) BETWEEN 1 AND 200),
  name_key text GENERATED ALWAYS AS (pg_catalog.lower(pg_catalog.btrim(name))) STORED,
  address text NULL,
  phone text NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_by uuid NOT NULL REFERENCES user_accounts (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name_key),
  UNIQUE (tenant_id, id)
);

COMMENT ON TABLE expense_vendors IS
  'Reusable tenant vendor directory for daily expenses. A vendor can be selected on a whole form or on individual lines.';

CREATE INDEX expense_vendors_tenant_status_idx
  ON expense_vendors (tenant_id, status, name_key);

CREATE OR REPLACE FUNCTION bomi.enforce_expense_vendor_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF CURRENT_USER = 'bomi_app' THEN
    NEW.tenant_id := bomi.current_tenant_id();
    IF TG_OP = 'INSERT' THEN
      NEW.created_by := bomi.current_user_account_id();
      NEW.created_at := pg_catalog.now();
    END IF;
    NEW.updated_at := pg_catalog.now();
    IF NOT bomi.is_active_member(NEW.tenant_id) THEN
      RAISE EXCEPTION 'active tenant membership required' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER expense_vendors_enforce
  BEFORE INSERT OR UPDATE ON expense_vendors
  FOR EACH ROW EXECUTE FUNCTION bomi.enforce_expense_vendor_write();
CREATE TRIGGER expense_vendors_audit
  AFTER INSERT OR UPDATE ON expense_vendors
  FOR EACH ROW EXECUTE FUNCTION bomi.record_organisation_change();

-- One non-void daily expense form per creator per purchase date.
CREATE UNIQUE INDEX form_instances_daily_expense_one_per_day
  ON form_instances (tenant_id, created_by, (data ->> 'purchaseDate'))
  WHERE template_code = 'daily_expense'
    AND status <> 'void'
    AND data ->> 'purchaseDate' IS NOT NULL;

COMMENT ON INDEX form_instances_daily_expense_one_per_day IS
  'A person keeps one daily expense form per date. Add a line to the existing draft instead of creating a duplicate.';

REVOKE ALL ON FUNCTION bomi.enforce_expense_vendor_write() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.enforce_expense_vendor_write() TO bomi_app;
