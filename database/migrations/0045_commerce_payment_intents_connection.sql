-- SC-PAY INT-01a2: bind payment intents to business connections (nullable for legacy rows).

ALTER TABLE commerce_payment_intents
  ADD COLUMN IF NOT EXISTS connection_id uuid;

DO $intent_conn_fk$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_payment_intents_connection_id_fkey'
  ) THEN
    ALTER TABLE commerce_payment_intents
      ADD CONSTRAINT commerce_payment_intents_connection_id_fkey
      FOREIGN KEY (tenant_id, connection_id)
      REFERENCES commerce_business_payment_connection (tenant_id, id);
  END IF;
END
$intent_conn_fk$;

CREATE INDEX IF NOT EXISTS commerce_payment_intents_connection_idx
  ON commerce_payment_intents (tenant_id, connection_id)
  WHERE connection_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS commerce_payment_intents_one_non_terminal_per_order_idx
  ON commerce_payment_intents (tenant_id, order_id)
  WHERE status NOT IN ('succeeded', 'failed', 'abandoned', 'refunded_partial', 'refunded_full');