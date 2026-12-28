-- Forms: richer expense vendor directory (account + bank) and public vendor list parity.

ALTER TABLE expense_vendors
  ADD COLUMN IF NOT EXISTS account_number text NULL
    CHECK (account_number IS NULL OR pg_catalog.length(pg_catalog.btrim(account_number)) BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS bank text NULL
    CHECK (bank IS NULL OR pg_catalog.length(pg_catalog.btrim(bank)) BETWEEN 1 AND 200);

COMMENT ON COLUMN expense_vendors.account_number IS
  'Vendor bank account number for reimbursements and supplier payments.';
COMMENT ON COLUMN expense_vendors.bank IS
  'Bank or financial institution name for the vendor account.';

DROP FUNCTION IF EXISTS bomi.form_public_vendors(text);

CREATE OR REPLACE FUNCTION bomi.form_public_vendors(p_token_hash text)
RETURNS TABLE (
  id uuid,
  name text,
  address text,
  phone text,
  account_number text,
  bank text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT vendor.id,
         vendor.name,
         vendor.address,
         vendor.phone,
         vendor.account_number,
         vendor.bank
    FROM public.form_instances AS instance
    JOIN public.expense_vendors AS vendor
      ON vendor.tenant_id = instance.tenant_id
     AND vendor.status = 'active'
   WHERE instance.public_token_hash = p_token_hash
     AND instance.token_expires_at > pg_catalog.now()
     AND instance.status IN ('draft', 'clarification_required')
     AND instance.template_code = 'daily_expense'
   ORDER BY vendor.name, vendor.id
$$;

REVOKE ALL ON FUNCTION bomi.form_public_vendors(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bomi.form_public_vendors(text) TO bomi_app;