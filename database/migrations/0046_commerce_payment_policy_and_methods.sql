-- SC-PAY INT-01c: OD-PAY-01 payment methods, COD policy, late-success review.

ALTER TABLE commerce_orders
  ADD COLUMN IF NOT EXISTS payment_method text;

UPDATE commerce_orders
   SET payment_method = 'not_required'
 WHERE payment_method IS NULL;

ALTER TABLE commerce_orders
  ALTER COLUMN payment_method SET NOT NULL,
  ALTER COLUMN payment_method SET DEFAULT 'not_required';

DO $payment_method_check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'commerce_orders_payment_method_check'
  ) THEN
    ALTER TABLE commerce_orders
      ADD CONSTRAINT commerce_orders_payment_method_check
      CHECK (payment_method IN (
        'online_prepaid',
        'pos_prepaid',
        'cash_on_delivery',
        'cash_on_collection',
        'manual_offline',
        'not_required'
      ));
  END IF;
END
$payment_method_check$;

CREATE TABLE IF NOT EXISTS commerce_business_payment_policy (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  business_id uuid NOT NULL,
  cod_allowed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, business_id),
  FOREIGN KEY (tenant_id, business_id) REFERENCES businesses (tenant_id, id)
);

COMMENT ON TABLE commerce_business_payment_policy IS
  'Business-level payment policy (OD-COD-01). COD default OFF.';

CREATE TABLE IF NOT EXISTS commerce_storefront_payment_policy (
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  storefront_id uuid NOT NULL,
  cod_restricted boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, storefront_id),
  FOREIGN KEY (tenant_id, storefront_id) REFERENCES commerce_storefronts (tenant_id, id)
);

COMMENT ON TABLE commerce_storefront_payment_policy IS
  'Storefront may restrict COD when business allows; cannot override business disallow.';

CREATE TABLE IF NOT EXISTS commerce_payment_late_success_review (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants (id),
  order_id uuid NOT NULL,
  payment_intent_id uuid NOT NULL,
  provider_event_id text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'refunded_manually')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolver_user_account_id uuid REFERENCES user_accounts (id),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES commerce_orders (tenant_id, id),
  FOREIGN KEY (tenant_id, payment_intent_id) REFERENCES commerce_payment_intents (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS commerce_payment_late_success_review_open_idx
  ON commerce_payment_late_success_review (tenant_id, status, created_at DESC)
  WHERE status = 'open';

ALTER TABLE commerce_business_payment_policy OWNER TO bomi_payment_owner;
ALTER TABLE commerce_storefront_payment_policy OWNER TO bomi_payment_owner;
ALTER TABLE commerce_payment_late_success_review OWNER TO bomi_payment_owner;