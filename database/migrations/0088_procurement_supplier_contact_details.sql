-- Procurement supplier contact and payment details (optional; name remains required).

ALTER TABLE procurement_suppliers
  ADD COLUMN IF NOT EXISTS address text NULL
    CHECK (address IS NULL OR pg_catalog.length(pg_catalog.btrim(address)) BETWEEN 1 AND 1000),
  ADD COLUMN IF NOT EXISTS phone text NULL
    CHECK (phone IS NULL OR pg_catalog.length(pg_catalog.btrim(phone)) BETWEEN 1 AND 50),
  ADD COLUMN IF NOT EXISTS email text NULL
    CHECK (
      email IS NULL
      OR (
        pg_catalog.length(pg_catalog.btrim(email)) BETWEEN 3 AND 200
        AND pg_catalog.btrim(email) ~* '^[^@]+@[^@]+\.[^@]+$'
      )
    ),
  ADD COLUMN IF NOT EXISTS account_number text NULL
    CHECK (account_number IS NULL OR pg_catalog.length(pg_catalog.btrim(account_number)) BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS bank text NULL
    CHECK (bank IS NULL OR pg_catalog.length(pg_catalog.btrim(bank)) BETWEEN 1 AND 200);

COMMENT ON COLUMN procurement_suppliers.address IS 'Supplier street or trading address for reach-out and records.';
COMMENT ON COLUMN procurement_suppliers.phone IS 'Primary contact phone number.';
COMMENT ON COLUMN procurement_suppliers.email IS 'Optional contact email.';
COMMENT ON COLUMN procurement_suppliers.account_number IS 'Bank account number for supplier payments.';
COMMENT ON COLUMN procurement_suppliers.bank IS 'Bank or financial institution name.';