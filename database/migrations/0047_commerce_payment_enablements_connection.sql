-- SC-PAY INT-01: storefront enablements may reference a business connection.

ALTER TABLE commerce_storefront_payment_provider_enablements
  ADD COLUMN IF NOT EXISTS connection_id uuid;

DO $enablement_conn_fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'commerce_storefront_payment_enablements_connection_id_fkey'
  ) THEN
    ALTER TABLE commerce_storefront_payment_provider_enablements
      ADD CONSTRAINT commerce_storefront_payment_enablements_connection_id_fkey
      FOREIGN KEY (tenant_id, connection_id)
      REFERENCES commerce_business_payment_connection (tenant_id, id);
  END IF;
END
$enablement_conn_fk$;

CREATE INDEX IF NOT EXISTS commerce_storefront_payment_enablements_connection_idx
  ON commerce_storefront_payment_provider_enablements (tenant_id, connection_id)
  WHERE connection_id IS NOT NULL;